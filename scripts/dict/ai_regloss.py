import argparse
import csv
import fcntl
import hashlib
import json
import re
from collections import defaultdict
from functools import cache
from itertools import islice
from pathlib import Path
from typing import NamedTuple

from scripts.dict.build_contextual_glosses import DATA, INTERLINEAR, load_books, verses

CACHE = Path(__file__).with_name("regloss.json")
PROMPT = """Interlinear FR/ES v1. Translate only the requested zero-based index into short natural French and Spanish glosses. Return the same index. The verse lists [original, STEP English] in order. Interpret the original in context, using the lemma, morphology and definition. English may mislead. Include attached prefixes and suffixes but never absorb a neighboring word. Resolve pronoun role, modifier vs standalone, purpose vs cause, gender, number, articles and verb person and tense in context. No explanations or alternatives."""
BATCH_PROMPT = """Interlinear FR/ES batch v1. Each ref lists [original, STEP English] words in order and targets with zero-based indices. Return JSON glosses, one per target with exact ref and index. Translate ONLY the marked word into short natural French and Spanish. Include attached prefixes and suffixes, never a neighbor. Prefer original morphology and verse sense over English. Check hints against context. Resolve article, modifier vs standalone pronoun, purpose vs cause, gender, number, verb person and tense. No explanations or alternatives."""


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
    if focus.startswith("batch:"):
        context["focus"] = focus.removeprefix("batch:")
        context["target"] = context["words"][index]
        context["definition"] = meaning[:150]
        ref = book + "/" + verse
        target = {k: v for k, v in context.items() if k not in ("book", "verse", "words")}
        context = {ref: {"words": context["words"], "targets": [target]}}
        return [{"role": "system", "content": BATCH_PROMPT}, {"role": "user", "content": compact(context)}]
    prompt = PROMPT
    if model.startswith("qwen/"):
        prompt += " Return JSON."
    if focus:
        prompt += " Review v2. Check the editorial hint against the text. Translate the target alone. Return JSON."
        context["focus"] = focus
    if model == "qwen/qwen3.8-flash" or focus:
        context["target"] = context["words"][index]
    return [{"role": "system", "content": prompt}, {"role": "user", "content": compact(context)}]


def batch_messages(requests):
    grouped = {}
    for request in requests:
        for ref, verse in json.loads(request[1]["content"]).items():
            if ref in grouped:
                grouped[ref]["targets"].extend(verse["targets"])
            else:
                grouped[ref] = verse
    return [{"role": "system", "content": BATCH_PROMPT}, {"role": "user", "content": compact(grouped)}]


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


def pending(review, model, records, batched):
    books = {b["id"]: b for b in load_books()}

    @cache
    def load(book):
        rows = json.loads((INTERLINEAR / "books" / f"{book}.json").read_bytes())
        source = {f"{v['chapter']}:{v['verse']}": v["words"] for v in verses(books[book])}
        return rows, source

    seen = set()
    with review.open() as stream:
        for item in csv.DictReader(stream, delimiter="\t"):
            if item["verdict"] != "flag":
                continue
            book, verse, index = item["book"], item["verse"], int(item["index"])
            rows, source = load(book)
            row = rows[verse]
            if not 0 <= index < len(row) or row[index] != [item[k] for k in ("en", "fr", "es")]:
                continue
            if any("H3731" in (word.get("strong") or "") for word in source[verse]):
                continue
            focus = ("batch:" if batched else "") + item.get("focus", "")
            try:
                request = messages(book, verse, index, source[verse], row, model, focus)
            except (KeyError, ValueError) as error:
                print("Missing lexicon entry", book, verse, index, error)
                continue
            key = digest([model, request])
            position = book, verse, index
            if key in records or position in seen:
                continue
            seen.add(position)
            yield key, Proposal(model, book, verse, index, None, focus), request


def unpack(answer, proposals):
    result = json.loads(answer)
    if not isinstance(result, dict) or set(result) != {"glosses"} or not isinstance(result["glosses"], list):
        raise ValueError("Expected batch glosses")
    answers = {}
    for item in result["glosses"]:
        if not isinstance(item, dict) or set(item) != {"ref", "index", "fr", "es"}:
            raise ValueError("Expected one indexed gloss per target")
        ref = item.pop("ref")
        if not isinstance(ref, str) or type(item["index"]) is not int:
            raise ValueError("Invalid position")
        position = ref, item["index"]
        if position in answers:
            raise ValueError("Duplicate position")
        answers[position] = compact(item)
    expected = [(p.book + "/" + p.verse, p.index) for p in proposals]
    if answers.keys() != set(expected):
        raise ValueError("Missing or shifted position")
    return [answers[position] for position in expected]


def generate(review, model, ledger, limit, batch_size=0):
    from scripts.dict.regloss_client import complete

    records = json.loads(CACHE.read_bytes()) if CACHE.exists() else {}
    targets = pending(review, model, records, batch_size > 0)
    for _ in range(limit):
        batch = list(islice(targets, batch_size or 1))
        if not batch:
            return
        keys, proposals, requests = zip(*batch)
        if batch_size:
            answer = complete(model, batch_messages(requests), ledger, len(batch))
            answers = unpack(answer, proposals)
        else:
            answers = [complete(model, requests[0], ledger)]
        for key, proposal, answer in zip(keys, proposals, answers, strict=True):
            records[key] = proposal._replace(answer=answer)
        temp = CACHE.with_suffix(".tmp")
        temp.write_text(compact(records) + "\n")
        temp.replace(CACHE)
        for key in keys:
            p = records[key]
            print(p.book, p.verse, p.index, p.answer, key, digest(p), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("review", type=Path)
    parser.add_argument("--model", required=True)
    parser.add_argument("--ledger", type=Path, required=True)
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--batch-size", type=int, choices=range(1, 65), default=0, metavar="1-64")
    args = parser.parse_args()
    with Path(__file__).open() as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        generate(**vars(args))
