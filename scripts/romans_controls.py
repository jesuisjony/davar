"""Offline comparison packets for Romans 6. No provider or release route."""
import hashlib
import json

from scripts.romans_evidence import GREEK, REVISION, ROOT, only

TARGETS = {
    1: {6: "G0266", 9: "G5485"},
    14: {1: "G0266", 10: "G3551", 13: "G5485"},
    15: {8: "G3551", 11: "G5485"},
}


def build(root=ROOT):
    sources = {}

    def read(name, path):
        raw = (root / path).read_bytes()
        sources[name] = dict(path=path, sha256=hashlib.sha256(raw).hexdigest())
        return json.loads(raw)

    chapter = read("sblgnt", f"{GREEK}/books/romans/6.json")
    lexicon = read("lexicon", f"{GREEK}/lexicon.json")
    tth = read("tth", "data/tth/json/romanos.json")
    if (chapter["book"], chapter["chapter"], chapter["edition"], chapter["revision"],
            chapter["complete"], tth["book_info"]["book_id"]) != (
            "romans", 6, "sblgnt", REVISION, True, "romanos"):
        raise ValueError("unexpected sources")
    spanish = only(tth["chapters"], chapter=6)
    packets = []
    for number, targets in TARGETS.items():
        ref = f"Rom.6.{number}"
        verse = only(chapter["verses"], verse=number)
        if verse["source_ref"] != ref or verse["chapter"] != 6:
            raise ValueError("wrong passage")
        if not only(spanish["verses"], verse=number)["tth"].strip():
            raise ValueError("empty baseline")
        units = [dict(id="verse", kind="verse", members=[ref])]
        records = []

        def add(kind, source, locator, links, **details):
            records.append(dict(kind=kind, source=source, locator=locator, units=links,
                                context=ref, origin="imported", **details))

        add("EXISTING_TRANSLATION", "tth", f"romanos/6/{number}/tth", ["verse"],
            role="baseline", locale="es")
        for index, identity in targets.items():
            word = only(verse["words"], index=index)
            entry = lexicon[identity]
            token = f"{ref}#{index:02}=NKO"
            if (word["ref"] != token or word["strong"] != identity or not word["morph"]
                    or entry["strong"] != identity or entry["lemma"] != word["lemma"]
                    or not entry["definitions"].get("es")):
                raise ValueError("unexpected lexical evidence")
            units.extend([dict(id=token, kind="token", members=[token]),
                          dict(id=identity, kind="lexical_concept", members=[identity])])
            add("SOURCE_TEXT", "sblgnt", ref, ["verse", token],
                tokens=[{k: word[k] for k in ("ref", "lemma", "morph", "strong")}])
            add("LEXICAL_DATA", "lexicon", f"{identity}.lemma", [token, identity],
                role="identity", lemma=entry["lemma"])
        packets.append(dict(schema="translation-evidence/v1", passage=ref, sources=sources,
                            units=units, records=records,
                            excludedSpanishDefinitions=[
                                dict(identity=key, source=lexicon[key]["definitions"]["es"]["source"],
                                     status=lexicon[key]["definitions"]["es"]["review_status"])
                                for key in targets.values()],
                            unavailable=[
                                "TS2009", "LXX", "aligned commentary", "custom definition"]))
    return packets


if __name__ == "__main__":
    print(json.dumps(build(), sort_keys=True, ensure_ascii=False))
