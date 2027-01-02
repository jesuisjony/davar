import argparse
import csv
import hashlib
import re
from collections import Counter, defaultdict
from pathlib import Path

from .sources import STEPBIBLE_COMMIT
from .stable_json import read_json, write_json

DATA = Path(__file__).resolve().parents[2] / "data"
OUTPUT = DATA / "greek/preview/greek/releases/sblgnt" / STEPBIBLE_COMMIT / "lxx.json"
SHA256 = "965cb0599beed2fe31283b615bcc3691" "78141c0e718a66d97518d94309cfc124"
PARTICLES = {"ב": "Hb", "ו": "Hc", "ה": "Hd", "כ": "Hk", "ל": "Hl", "מ": "Hm"}


def dictionary() -> dict:
    lexicon = DATA / "dict/lexicon"
    words = read_json(lexicon / "words.json") | read_json(lexicon / "roots.json")
    entries = read_json(DATA / "dict/interlinear/entries.json")
    result = {}
    for key, word in words.items():
        gloss = entries[key]["gloss"]
        result[key] = {
            "lemma": word["lemma"],
            "transliteration": word.get("translit_en") or word["transliteration"],
            **gloss,
        }
    for key in PARTICLES.values():
        prefix = read_json(DATA / f"dict/prefixes/entries/{key}.json")
        result[key] = {
            "lemma": prefix["main_form"],
            "transliteration": prefix["transliteration_en"],
            "en": prefix["meanings"]["en"][0],
            "es": prefix["meanings"]["es"][0],
        }
    return result


def consonants(text: str) -> str:
    return re.sub("[^א-ת]", "", text)


def hebrew_id(row: dict, words: dict) -> str | None:
    numbers = row["strongnumberx"]
    if numbers.isdigit():
        return f"H{int(numbers)}"
    lemmas = [consonants(row[field]) for field in ("stronglemma", "lemma")]
    for strong in numbers.split("|"):
        key = f"H{int(strong if strong.isdigit() else strong[:-1])}"
        if key in words and consonants(words[key]["lemma"]) in lemmas:
            return key
    if row["class"] in {"prep", "art", "cj"}:
        return PARTICLES.get(lemmas[0]) or PARTICLES.get(lemmas[1])
    if row["class"] in {"pron", "x", "ptcl"}:
        return None
    return key


def rank(item: tuple[str, int]) -> tuple:
    key, count = item
    return -count, int(key[1:]) if key[1:].isdigit() else float("inf"), key


def equivalents(rows, words: dict) -> dict:
    counts = defaultdict(Counter)
    for row in rows:
        if not row["greekstrong"]:
            continue
        key = hebrew_id(row, words)
        if key not in words:
            continue
        for number in row["greekstrong"].split("|"):
            greek = int(number.removeprefix("G").removesuffix("G"))
            counts[f"G{greek}"][key] += 1
    return {
        greek: [
            {"id": key, **words[key], "count": count}
            for key, count in sorted(counter.items(), key=rank)[:5]
        ]
        for greek, counter in counts.items()
    }


def generate(source: Path, output: Path) -> None:
    if hashlib.sha256(source.read_bytes()).hexdigest() != SHA256:
        raise ValueError("MACULA Hebrew SHA-256 mismatch")
    with source.open(encoding="utf-8", newline="") as stream:
        rows = csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_NONE)
        write_json(output, equivalents(rows, dictionary()), compact=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("tsv", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    generate(args.tsv, args.output)
