import argparse
import json
import re
from pathlib import Path
from urllib.request import urlopen
from xml.etree import ElementTree

DATA = Path(__file__).resolve().parents[2] / "data"
REVISION = "cead258c2b143966d9890bbe8e38d375b5fff6a7"
BASE = f"https://raw.githubusercontent.com/ubsicap/ubs-open-license/{REVISION}/dictionaries"
DICTIONARIES = {"hebrew": "UBSHebrewDic-v0.9.4", "greek": "UBSGreekNTDic-v1.1"}
PREFERRED_SENSES = {
    "H430": "000396001003000",
    "H853": "000791003001000",
    "H854": "000791002001000",
    "H855": "000791001001000",
    "H7225": "006658001001000",
}
EDITORIAL_GLOSSES = {
    "H853": {
        "en": "direct object marker",
        "es": "marca de objeto directo",
        "fr": "marque du complément direct",
    },
    "G1510": {"en": "to be", "es": "ser, estar", "fr": "être"},
}


def clean(text):
    text = re.sub(r"\{L:([^<}]+)[^}]*\}", r"\1", text or "")
    text = re.sub(r"\{[^}]*\}|<[^>]+>|[►◄]|\|s[^|]*\|s\*|\|i\*?", "", text)
    return " ".join(text.replace(" = ", " ").split()).strip(" ;=").replace(" .", ".")


def concise(text):
    text = clean(text).split(". ")[0]
    if len(text) > 60:
        text = re.split(r"[,;] ", text)[0]
    return text if len(text) <= 80 else ""


def ubs_entries(source_dir, dictionary, lang):
    name = f"{DICTIONARIES[dictionary]}-{lang}.JSON"
    if source_dir:
        return json.loads((source_dir / name).read_bytes())
    with urlopen(f"{BASE}/{dictionary}/JSON/{name}", timeout=90) as response:
        return json.load(response)


def strong_keys(entry):
    for code in entry["StrongCodes"]:
        match = re.fullmatch(r"([HAG])(\d+)[a-z]?", code)
        if match:
            number = int(match[2])
            yield f"G{number:04}" if match[1] == "G" else f"H{number}"


def add_ubs(entries, source_dir, dictionary, lang):
    scores = {}
    for entry in ubs_entries(source_dir, dictionary, lang):
        for key in strong_keys(entry):
            row = entries.setdefault(key, {"gloss": {}})
            for form in entry["BaseForms"]:
                if lang == "en" and key.startswith("G"):
                    for field, label in [
                        ("Etymologies", "From"),
                        ("RelatedLemmas", "Related"),
                    ]:
                        words = [
                            clean(item["Word"])
                            for item in form[field] or []
                            if item["Word"]
                        ]
                        if words:
                            row.setdefault(
                                "derivation", f"{label}: {', '.join(words[:4])}"
                            )
                for meaning in form["LEXMeanings"]:
                    score = (
                        meaning["LEXID"] == PREFERRED_SENSES.get(key),
                        len(meaning["LEXReferences"]),
                    )
                    if key in scores and score <= scores[key]:
                        continue
                    for sense in meaning["LEXSenses"]:
                        glosses = [concise(g) for g in sense["Glosses"]]
                        gloss = next((g for g in glosses if g and g != "-"), "")
                        if not gloss and key not in EDITORIAL_GLOSSES:
                            continue
                        scores[key] = score
                        row["gloss"][lang] = gloss
                        if lang == "fr":
                            short = clean(sense["DefinitionShort"]) or gloss
                            fuller = clean(sense["DefinitionLong"]) or short
                            row["fr"] = {"short": gloss or short, "fuller": fuller}
                        break


def add_hebrew(entries):
    lexicon = DATA / "dict/lexicon"
    roots = json.loads((lexicon / "roots.json").read_bytes())
    words = json.loads((lexicon / "words.json").read_bytes())
    for key, word in (roots | words).items():
        row = entries.setdefault(key, {"gloss": {}})
        for definition in word["definitions"]:
            for lang in ("en", "es"):
                text = concise(definition.get(f"text_{lang}"))
                if text:
                    row["gloss"].setdefault(lang, text)
    for entry in ElementTree.parse(DATA / "dict/raw/HebrewStrong.xml").getroot():
        key = entry.get("id")
        row = entries.setdefault(key, {"gloss": {}})
        if not row["gloss"]:
            name = entry.findtext("{*}meaning/{*}def")
            if name:
                row["gloss"]["en"] = name
        source = entry.find("{*}source")
        parts = []
        if source is not None:
            for link in source.findall(".//{*}w[@src]"):
                link.text = link.get("src")
            if text := clean("".join(source.itertext())):
                parts.append(text)
        root = words.get(key, {}).get("root_ref")
        if root in roots:
            parts.append(f"Root: {roots[root]['lemma']} ({root})")
        if parts:
            row["derivation"] = ". ".join(parts)


def add_greek(entries):
    preview = DATA / "greek/preview/greek"
    revision = json.loads((preview / "manifest.json").read_bytes())["revision"]
    lexicon = preview / "releases/sblgnt" / revision / "lexicon.json"
    for strong, word in json.loads(lexicon.read_bytes()).items():
        key = re.match(r"G[0-9]+", strong).group()
        row = entries.setdefault(key, {"gloss": {}})
        for lang in ("en", "es"):
            short = concise(word["definitions"].get(lang, {}).get("short"))
            if short:
                row["gloss"].setdefault(lang, short)
        fuller = word["definitions"].get("en", {}).get("fuller", "")
        heading = " ".join(fuller.splitlines()[:2]).split("[")[0]
        note = re.search(r"\((?:<\s*)?([\u0370-\u03ff\u1f00-\u1fff ,+]+)\)", heading)
        if note:
            row.setdefault("derivation", f"Related: {note[1]}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path)
    args = parser.parse_args()
    entries = {}
    for dictionary in DICTIONARIES:
        for lang in ("en", "es", "fr"):
            add_ubs(entries, args.source_dir, dictionary, lang)
    add_hebrew(entries)
    add_greek(entries)
    for key, gloss in EDITORIAL_GLOSSES.items():
        entries[key]["gloss"] = gloss
    entries["G1510"]["derivation"] = entries["G2258"]["derivation"]
    entries = {key: row for key, row in entries.items() if row["gloss"]}
    output = DATA / "dict/interlinear/entries.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(entries, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
