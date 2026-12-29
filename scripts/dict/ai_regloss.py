import argparse
import csv
import fcntl
import hashlib
import json
import re
from collections import defaultdict
from functools import cache
from pathlib import Path
from typing import NamedTuple

from scripts.dict.build_contextual_glosses import DATA, INTERLINEAR, load_books, verses

CACHE = Path(__file__).with_name("regloss.json")
PROMPT = """Interlinear FR/ES v1. Translate only the requested zero-based index into short natural French and Spanish glosses. Return the same index. The verse lists [original, STEP English] in order. Interpret the original in context, using the lemma, morphology and definition. English may mislead. Include attached prefixes and suffixes but never absorb a neighboring word. Resolve pronoun role, modifier vs standalone, purpose vs cause, gender, number, articles and verb person and tense in context. No explanations or alternatives."""


class Proposal(NamedTuple):
    model: str
    book: str
    verse: str
    index: int
    answer: str | None
    focus: str = ""


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


@cache
def lexicon(greek):
    if greek:
        root = DATA / "greek/preview/greek"
        revision = json.loads((root / "manifest.json").read_bytes())["revision"]
        return json.loads((root / "releases/sblgnt" / revision / "lexicon.json").read_bytes())
    root = DATA / "dict/lexicon"
    return json.loads((root / "roots.json").read_bytes()) | json.loads((root / "words.json").read_bytes())


def messages(book, verse, index, words, row, model, focus=""):
    if not 0 <= index < len(row) or len(row[index] or []) != 3:
        raise ValueError((book, verse, index))
    word = words[index]
    strong = word["strong"].split("/")[-1]
    greek = strong.startswith("G")
    if strong in ("Hb", "Hl"):
        particle = json.loads((DATA / "dict/prefixes/entries" / f"{strong}.json").read_bytes())
        entry = {"lemma": particle["main_form"]}
        meaning = ", ".join(particle["meanings"]["en"])
    elif greek:
        entry = lexicon(True)[strong]
        definition = entry["definitions"]["en"]
        meaning = definition["short"] + " " + definition.get("fuller", "")
    else:
        entry = lexicon(False)[strong]
        meaning = "; ".join(d["text_en"] for d in entry["definitions"] if d.get("text_en") and d.get("source") in ("bdb", "strong", "strongs"))
    if not meaning.strip():
        raise ValueError(strong)
    context = {
        "book": book, "verse": verse, "index": index,
        "words": [[w["text"], cell and cell[0]] for w, cell in zip(words, row, strict=True)],
        "lemma": word["lemma"] if greek else entry["lemma"],
        "strong": word["strong"], "morph": word["morph"], "definition": meaning[:500],
    }
    prompt = PROMPT
    if model.startswith("qwen/"):
        prompt += " Return JSON."
    if focus:
        prompt += " Review v2. Check the editorial hint against the text. Translate the target alone. Return JSON."
        context["focus"] = focus
    if model == "qwen/qwen3.8-flash" or focus:
        context["target"] = context["words"][index]
    return [{"role": "system", "content": prompt}, {"role": "user", "content": compact(context)}]


def digest(value):
    return hashlib.sha256(compact(value).encode()).hexdigest()


REVIEW = CACHE.with_name("regloss_d60.json")
LATIN = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿŒœ]+(?:[ ’'-][A-Za-zÀ-ÖØ-öø-ÿŒœ]+)*")
ENGLISH = set("the of with and or from into this these those their your his she they them which shall was were will have has been that".split())


def validate(answer, index, english):
    if not isinstance(answer, str):
        raise ValueError("Empty response")
    result = json.loads(answer)
    if not isinstance(result, dict) or set(result) != {"index", "fr", "es"}:
        raise ValueError("Expected a single gloss pair")
    if type(result["index"]) is not int or result["index"] != index:
        raise ValueError("Shifted position")
    pair = [result["fr"], result["es"]]
    source_words = set(re.findall(r"[a-z]{3,}", english.casefold()))
    for text in pair:
        if not isinstance(text, str) or len(text) > 60 or len(text.split()) > 9 or not LATIN.fullmatch(text):
            raise ValueError("Invalid gloss")
        tokens = re.findall(r"[a-zà-öø-ÿœ]+", text.casefold())
        if text.casefold() == english.casefold() or (ENGLISH | source_words).intersection(tokens):
            raise ValueError("English residue")
    return pair


def reviewed():
    records = json.loads(CACHE.read_bytes())
    accepted = defaultdict(dict)
    for key, signature in json.loads(REVIEW.read_bytes()).items():
        record = records[key]
        proposal = Proposal(*record)
        position = proposal.verse, proposal.index
        if signature != digest(record) or position in accepted[proposal.book]:
            raise ValueError(f"Changed or duplicate approval: {key}")
        accepted[proposal.book][position] = key, proposal
    return accepted


def apply_review(book, rows, approvals):
    if not approvals:
        return
    name = book["id"]
    source = {f"{v['chapter']}:{v['verse']}": v["words"] for v in verses(book)}
    for (verse, index), (key, proposal) in approvals.items():
        row = rows[verse]
        request = messages(name, verse, index, source[verse], row, proposal.model, proposal.focus)
        if digest([proposal.model, request]) != key:
            raise ValueError(f"Stale context: {name} {verse} {index}")
        row[index][1:] = validate(proposal.answer, index, row[index][0])


def generate(review, model, ledger, limit):
    from scripts.dict.regloss_client import complete

    records = json.loads(CACHE.read_bytes()) if CACHE.exists() else {}
    books = {b["id"]: b for b in load_books()}
    targets = defaultdict(list)
    with review.open() as stream:
        for item in csv.DictReader(stream, delimiter="\t"):
            if item["verdict"] == "flag":
                targets[item["book"]].append(item)
    for book, items in targets.items():
        rows = json.loads((INTERLINEAR / "books" / f"{book}.json").read_bytes())
        source = {f"{v['chapter']}:{v['verse']}": v["words"] for v in verses(books[book])}
        for item in items:
            verse, index = item["verse"], int(item["index"])
            row = rows[verse]
            if not 0 <= index < len(row) or row[index] != [item[k] for k in ("en", "fr", "es")]:
                continue
            focus = item.get("focus", "")
            try:
                request = messages(book, verse, index, source[verse], row, model, focus)
            except KeyError as error:
                print("Missing lexicon entry", book, verse, index, error)
                continue
            key = digest([model, request])
            if key in records:
                continue
            if limit <= 0:
                return
            answer = complete(model, request, ledger)
            records[key] = Proposal(model, book, verse, index, answer, focus)
            temp = CACHE.with_suffix(".tmp")
            temp.write_text(compact(records) + "\n")
            temp.replace(CACHE)
            limit -= 1
            print(book, verse, index, answer, key, digest(records[key]), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("review", type=Path)
    parser.add_argument("--model", required=True)
    parser.add_argument("--ledger", type=Path, required=True)
    parser.add_argument("--limit", type=int, default=10)
    args = parser.parse_args()
    with Path(__file__).open() as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        generate(**vars(args))
