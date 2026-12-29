"""Inspect Romans coverage locally without exporting readings."""
import json
from collections import Counter

from scripts.romans_evidence import GREEK, REVISION, ROOT
from scripts.translation_review import digest


SPAN_INPUTS = "dfb41506d47c03c8824b7cbaad9385a59c83a188786a092e5839a0a45cbdd281"
TTH_SPANS = {
    "Rom.1.10[1.9]": (1, 10, 0, 4),
    "Rom.3.16": (3, 15, 8, 15),
    "Rom.3.25(3.26)": (3, 26, 0, 5),
    "Rom.7.10[7.9]": (7, 10, 0, 3),
    "Rom.9.12[9.11]": (9, 11, 25, 33),
    "Rom.9.28": (9, 27, 28, 43),
}


def inventory():
    versions = {}

    def read(path):
        data = json.loads((ROOT / path).read_bytes())
        versions[path] = digest(data)
        return data

    lexicon = read(f"{GREEK}/lexicon.json")
    baseline = read("data/tth/json/romanos.json")
    if baseline["book_info"]["book_id"] != "romanos":
        raise ValueError("unexpected baseline")
    translations = Counter((c["chapter"], v["verse"]) for c in baseline["chapters"]
                           for v in c["verses"] if v["tth"].strip())
    spans = {}
    passages = set()
    tokens = set()
    identities = set()
    issues = Counter()
    references = {}

    def flag(reason, ref):
        issues[reason] += 1
        references.setdefault(reason, []).append(ref)

    for number in range(1, 17):
        chapter = read(f"{GREEK}/books/romans/{number}.json")
        if (chapter["book"], chapter["chapter"], chapter["edition"], chapter["revision"]) != (
                "romans", number, "sblgnt", REVISION) or not chapter["complete"]:
            raise ValueError("unexpected chapter")
        for verse in chapter["verses"]:
            source = verse["source_ref"]
            if source in TTH_SPANS:
                chapter_id, target, start, stop = TTH_SPANS[source]
                if chapter_id != number or translations[chapter_id, target] != 1 or source in spans:
                    raise ValueError("ambiguous Romans span")
                spans[source] = dict(target=f"Rom.{chapter_id}.{target}", start=start, stop=stop,
                                     tokens=[word["ref"] for word in verse["words"]])
            if verse["verse"] is None:
                flag("non_numeric_reference", verse["source_ref"])
                continue
            key = (number, verse["verse"])
            ref = f"Rom.{number}.{key[1]}"
            if key in passages or verse["chapter"] != number or verse["source_ref"] != ref:
                raise ValueError("ambiguous verse")
            passages.add(key)
            if translations[key] != 1:
                flag("baseline_count", ref)
            for word in verse["words"]:
                token = word["ref"]
                if token in tokens or not token.startswith(ref + "#"):
                    raise ValueError("ambiguous token")
                tokens.add(token)
                identity = word.get("strong")
                if not word.get("morph"):
                    flag("missing_morphology", token)
                if not identity or identity not in lexicon or lexicon[identity]["strong"] != identity:
                    flag("unresolved_identity", token)
                    continue
                identities.add(identity)
                if lexicon[identity]["lemma"] != word["lemma"]:
                    flag("lemma_difference", token)

    chapters = sorted({chapter for chapter, *_ in TTH_SPANS.values()})
    inputs = [versions["data/tth/json/romanos.json"]]
    inputs.extend(versions[f"{GREEK}/books/romans/{n}.json"] for n in chapters)
    if digest(inputs) != SPAN_INPUTS:
        raise ValueError("Romans span inputs changed")
    if spans.keys() != TTH_SPANS.keys():
        raise ValueError("missing Romans span")
    statuses = Counter()
    for identity in sorted(identities):
        definition = lexicon[identity]["definitions"].get("es") or {}
        statuses[definition.get("review_status") or "unknown"] += 1
        if not (definition.get("short") or definition.get("fuller")):
            flag("missing_spanish_definition", identity)
        if not definition.get("source") or not definition.get("license"):
            flag("missing_attribution", identity)
    return dict(schema="romans-inventory/v1", revision=REVISION, inputs=digest(versions),
                verses=len(passages), tokens=len(tokens), identities=len(identities),
                baselineOnly=sorted(set(translations) - passages), definitionStates=dict(statuses),
                discrepancies=dict(issues), references=references, tthSpans=spans)


if __name__ == "__main__":
    print(json.dumps(inventory(), indent=2, sort_keys=True))
