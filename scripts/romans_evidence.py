"""Build the read-only Romans pilot. All locators refer to immutable input bytes."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = "5de0a47f35f0fc13dfe1430d104e5db8a4285f9c"
GREEK = f"data/greek/preview/greek/releases/sblgnt/{REVISION}"
STUDY = "content/besorah/romanos_6_union_con_el_Mesias_muerte_al_pecado_vida_nueva.md"
REF = "Rom.6.14"


def only(rows, **fields):
    matches = [r for r in rows if all(r.get(k) == v for k, v in fields.items())]
    if len(matches) != 1:
        raise ValueError("missing or ambiguous evidence locator")
    return matches[0]


def pilot():
    sources = {}

    def read(name, path):
        raw = (ROOT / path).read_bytes()
        sources[name] = dict(path=path, sha256=hashlib.sha256(raw).hexdigest())
        return json.loads(raw)

    chapter = read("sblgnt", f"{GREEK}/books/romans/6.json")
    if chapter["revision"] != REVISION or chapter["edition"] != "sblgnt":
        raise ValueError("source revision mismatch")
    verse = only(chapter["verses"], source_ref=REF, verse=14)
    words = [only(verse["words"], index=i) for i in (12, 13)]
    lexicon = read("lexicon", f"{GREEK}/lexicon.json")
    grace = lexicon["G5485"]
    if (words[-1]["strong"] != "G5485" or grace["lemma"] != words[-1]["lemma"]
            or not grace["definitions"]):
        raise ValueError("lexical identity mismatch")

    tth = read("tth", "data/tth/json/romanos.json")
    chapter_es = only(tth["chapters"], chapter=6)
    if tth["book_info"]["book_id"] != "romanos" or not only(chapter_es["verses"], verse=14)["tth"]:
        raise ValueError("TTH passage missing")

    sources["shaul"] = dict(repository="jesuisjony/shaul", path=STUDY,
                            revision="8a570a23414ff3bea0d566f291e6c9dbb8f415c9",
                            sha256="68c9e6e73c135e30f39421714bf98c091beb9f4b2bd67295fe7d33f0712db75c")
    units = [
        dict(id="verse", kind="verse", members=[REF]),
        dict(id="phrase", kind="phrase", members=[w["ref"] for w in words]),
        dict(id="token", kind="token", members=[words[-1]["ref"]]),
        dict(id="concept", kind="lexical_concept", members=["G5485"]),
    ]

    def evidence(kind, source, locator, targets, **details):
        return dict(kind=kind, source=source, locator=locator, units=targets,
                    context=REF, origin="imported", **details)

    records = [
        evidence("SOURCE_TEXT", "sblgnt", REF, ["verse", "phrase", "token"],
                 tokens=[{k: w[k] for k in ("ref", "lemma", "morph", "strong")} for w in words]),
        evidence("LEXICAL_DATA", "lexicon", "G5485.definitions", ["token", "concept"],
                 role="canonical", locales=sorted(grace["definitions"])),
        evidence("EXISTING_TRANSLATION", "tth", "romanos/6/14/tth", ["verse"],
                 role="baseline", locale="es"),
        evidence("COMMENTARY_TEACHING", "shaul", "L75", ["verse"],
                 role="study", anchor="#romanos_6_14"),
    ]
    return dict(schema="translation-evidence/v1", passage=REF, sources=sources,
                units=units, records=records,
                unavailable=["TS2009", "LXX", "Eric segment", "Natanael segment",
                             "Shaul transcript segment", "custom definition"])


def serialize():
    return json.dumps(pilot(), sort_keys=True, indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    print(serialize(), end="")
