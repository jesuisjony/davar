import argparse
import fcntl
import json
from functools import cache
from itertools import islice
from pathlib import Path

from scripts.dict import ai_regloss, regloss_client
from scripts.dict.ai_regloss import compact, digest, lexicon
from scripts.dict.build_contextual_glosses import DATA, INTERLINEAR, load_books, verses

MODEL = "google/gemini-2.5-flash-lite"
PROMPT = (
    "Independently proofread ALL numbered French and Spanish pairs, verse by verse. "
    "Rows [index,original,lemma,morphology,definition,English,FR,ES]. Skip rows with null FR or ES. "
    "Work in two passes: first parse original syntax and identify referents. Then read each target language "
    "across the verse and correct its actual errors. Especially check gender against the translated noun "
    "even when far away, articles and partitives, conjugation after relative pronouns, possessive case, "
    "idiomatic prepositions, negated pronouns, ambiguous senses and literal English calques. "
    "Do not flag style, alternative readings or interlinear word order. Each position translates only its "
    "original token including attached affixes. Do not duplicate negation, articles, subjects or objects "
    "already in neighboring rows. Output JSON glosses with exact ref,index,fr,es only where the existing "
    "pair is wrong and your replacement differs. Keep the correct language unchanged. If none return empty glosses."
)


@cache
def lookup(strong):
    if strong.startswith("G"):
        meaning = lexicon(True)[strong]["definitions"]["en"]
        return None, meaning["short"] + " " + meaning.get("fuller", "")
    entry = lexicon(False).get(strong)
    if entry:
        return entry["lemma"], "; ".join(
            d["text_en"] for d in entry["definitions"]
            if d.get("text_en") and d.get("source") in ("bdb", "strong", "strongs")
        )
    path = DATA / "dict/prefixes/entries" / f"{strong}.json"
    if not path.exists():
        return None, ""
    particle = json.loads(path.read_bytes())
    return particle["main_form"], ", ".join(particle["meanings"]["en"])


def corpus():
    for book in load_books():
        name = book["id"]
        rows = json.loads((INTERLINEAR / "books" / f"{name}.json").read_bytes())
        for verse in verses(book):
            key = f"{verse['chapter']}:{verse['verse']}"
            words = verse["words"]
            row = rows.get(key, [None] * len(words))
            data = []
            for index, (word, cell) in enumerate(zip(words, row, strict=True)):
                lemma, definition = lookup(word["strong"].split("/")[-1])
                glosses = cell or []
                data.append([
                    index, word["text"], lemma or word.get("lemma"), word.get("morph"),
                    definition[:105] or None, *glosses, *([None] * (3 - len(glosses))),
                ])
            yield f"{name}/{key}", data


def groups():
    batch = {}
    for ref, data in corpus():
        batch[ref] = data
        if len(batch) >= 6 or sum(map(len, batch.values())) >= 95:
            yield batch
            batch = {}
    if batch:
        yield batch


def messages(batch):
    return [{"role": "system", "content": PROMPT}, {"role": "user", "content": compact(batch)}]


def candidates(batch, flags):
    positions = {}
    for flag in flags:
        if not isinstance(flag, dict) or set(flag) != {"ref", "index", "fr", "es"}:
            continue
        ref, index = flag["ref"], flag["index"]
        if not isinstance(ref, str) or ref not in batch or type(index) is not int:
            continue
        if not 0 <= index < len(batch[ref]):
            continue
        position = ref, index
        positions[position] = None if position in positions else flag
    for (ref, index), flag in positions.items():
        words = batch[ref]
        english, fr, es = words[index][5:]
        if not flag or not all((english, fr, es)):
            continue
        answer = compact({"index": index, "fr": flag["fr"], "es": flag["es"]})
        try:
            pair = ai_regloss.validate(answer, index, english)
        except ValueError:
            continue
        if pair == [fr, es]:
            continue
        neighbors = words[max(0, index - 2):index] + words[index + 1:index + 3]
        if any(new != old and new in [word[col] for word in neighbors]
               for col, old, new in zip((6, 7), (fr, es), pair, strict=True)):
            continue
        yield flag


def export_candidates(cache_dir, limit=None):
    for batch in islice(groups(), limit):
        key = digest([MODEL, messages(batch)])
        result = json.loads((cache_dir / f"{key}.json").read_bytes())
        if result["refs"] != list(batch):
            raise ValueError(f"Mismatched verses in {key}")
        for flag in candidates(batch, result["glosses"]):
            print(compact({"batch": key, **flag}))


def generate(cache_dir: Path, ledger: Path, limit=None):
    if cache_dir.resolve().is_relative_to(DATA.parent) or ledger.resolve().is_relative_to(DATA.parent):
        raise ValueError("Keep the judge cache and usage ledger outside the repository")
    cache_dir.mkdir(parents=True, exist_ok=True)
    with Path(ai_regloss.__file__).open() as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        for batch in groups():
            if limit is not None and limit <= 0:
                break
            request = messages(batch)
            path = cache_dir / (digest([MODEL, request]) + ".json")
            if path.exists():
                continue
            positions = sum(map(len, batch.values()))
            answer = regloss_client.complete(MODEL, request, ledger, positions)
            result = json.loads(answer) if isinstance(answer, str) else answer
            flags = result["glosses"] if isinstance(result, dict) else result
            if not isinstance(flags, list):
                raise ValueError("Expected a list of gloss proposals")
            temp = path.with_suffix(".tmp")
            temp.write_text(compact({"refs": list(batch), "glosses": flags}))
            temp.replace(path)
            print(len(batch), len(flags), path.name, flush=True)
            if limit is not None:
                limit -= 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache-dir", type=Path, required=True)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--ledger", type=Path)
    mode.add_argument("--export-candidates", action="store_true")
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    if args.export_candidates:
        export_candidates(args.cache_dir, args.limit)
    else:
        generate(args.cache_dir, args.ledger, args.limit)
