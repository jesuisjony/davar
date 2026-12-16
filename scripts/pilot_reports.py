"""Prepare private review materials without submitting evidence to a provider."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from random import SystemRandom

from scripts.romans_controls import build
from scripts.romans_evidence import GREEK, REVISION, ROOT, only, pilot
from scripts.translation_review import Fixture, digest, record_review, run, store

BOOKS = {
    "romans": ("Rom", "es", "193", "independent reviews and adjudication"),
    "peter1": ("1Pe", "es", "191", "signed Romans comparison"),
    "peter2": ("2Pe", "es", "191", "signed Romans comparison"),
    "john": ("Jhn", "pt-BR", "190", "Peter comparison and Portuguese terminology review"),
}
RUBRIC = ("fidelity", "morphology", "names", "theology", "terminology", "fluency")
MEASURES = ("sourceAlignment", "definitionCoverage", "errorExamples", "terminologyDrift",
            "quotationHandling", "localePresentation", "webMobileOnlineOfflineParity",
            "activeMinutes", "cost", "latency", "replay", "adjudications", "risks", "signOff")


def inventory(book, lexicon):
    prefix, locale, issue, prerequisite = BOOKS[book]
    verses = {}
    identities = set()
    chapters = {}
    for index, path in enumerate(sorted((ROOT / GREEK / "books" / book).glob("*.json"),
                                        key=lambda f: int(f.stem)), 1):
        data = path.read_bytes()
        chapter = json.loads(data)
        if (chapter["book"], chapter["edition"], chapter["revision"], chapter["chapter"],
                path.stem, chapter["complete"]) != (book, "sblgnt", REVISION, index, str(index), True):
            raise ValueError("chapter identity mismatch")
        chapters[path.name] = hashlib.sha256(data).hexdigest()
        for verse in chapter["verses"]:
            ref = verse["source_ref"]
            number = verse["verse"]
            if (ref in verses or verse["chapter"] != index or not verse["words"]
                    or not ref.startswith(f"{prefix}.{index}.")
                    or (number is not None and ref != f"{prefix}.{index}.{number}")):
                raise ValueError("passage identity mismatch")
            terms = []
            for word in verse["words"]:
                identity = word["strong"]
                if (not word["morph"] or lexicon[identity]["strong"] != identity
                        or lexicon[identity]["lemma"] != word["lemma"]):
                    raise ValueError("unverified lexical evidence")
                terms.append(identity)
                identities.add(identity)
            verses[ref] = dict(terms=terms, state="blocked", needsSpanReview=number is None)
    if not verses:
        raise ValueError("missing book")
    return dict(issue=issue, locale=locale, prerequisite=prerequisite, chapters=chapters,
                text=verses, definitions=dict.fromkeys(sorted(identities), "blocked"),
                measurements=dict.fromkeys(MEASURES), recommendation="hold", publication="unpublished")


def simulate(root):
    provider = Fixture()
    rows = run(root, pilot(), provider, provider)
    if rows != run(root, pilot(), provider, provider) or any(
            row["reason"] != "supported" for row in rows):
        raise ValueError("mock replay incomplete")
    return [record_review(root, row, dict(candidate=row["candidate"],
                evidenceDigest=row["evidenceDigest"], reviewer="fixture-only",
                rationale="Synthetic wording cannot be approved", reviewedAt="fixture-only",
                state="rejected")) for row in rows]


def prepare(directory):
    if os.environ.get("DAVAR_PILOT_MODE") != "mock":
        raise ValueError("set DAVAR_PILOT_MODE=mock for offline use only")
    root = directory.resolve()
    if any((parent / ".git").exists() for parent in (root, *root.parents)):
        raise ValueError("choose a private directory outside Git")
    root.mkdir(mode=0o700, exist_ok=True)
    if root.stat().st_mode & 0o077 or root.stat().st_uid != os.getuid():
        raise ValueError("private directory required")
    lexicon = (ROOT / GREEK / "lexicon.json").read_bytes()
    entries = json.loads(lexicon)
    controls = build()
    reports = {name: inventory(name, entries) for name in BOOKS}
    manifest = dict(schema="pilot/v1", edition="sblgnt", revision=REVISION,
                    lexicon=hashlib.sha256(lexicon).hexdigest(), controls=digest(controls),
                    reports={name: digest(report) for name, report in reports.items()},
                    simulation=digest(simulate(root / "simulation")))
    store(root / "manifest.json", manifest)
    store(root / "controls.json", controls)
    for name, report in reports.items():
        store(root / f"{name}.json", report)
    store(root / "generalization.json", dict(issue="192", reports=manifest["reports"],
          decisions=dict.fromkeys(("localeRegistry", "termPolicy", "bundleVersions", "attribution",
                                   "privacy", "outages", "corrections", "rollback", "releaseApproval")),
          recommendation="hold", publication="unpublished"))
    return manifest, reports


def blind(directory, manifest, reports, batch):
    if (set(batch) != {"manifest", "book", "locale", "items"}
            or batch["manifest"] != digest(manifest) or batch["book"] not in reports
            or not isinstance(batch["items"], list) or not batch["items"]):
        raise ValueError("stale or incomplete batch")
    book = batch["book"]
    report = reports[book]
    if batch["locale"] != report["locale"]:
        raise ValueError("locale fallback forbidden")
    controls = {packet["passage"] for packet in build()}
    baseline = json.loads((ROOT / "data/tth/json/romanos.json").read_bytes())
    spanish = only(baseline["chapters"], chapter=6)
    choices = {}
    for item in batch["items"]:
        if set(item) != {"passage", "field", "identity", "baseline", "alternative"}:
            raise ValueError("invalid comparison")
        passage, field, term = item["passage"], item["field"], item["identity"]
        verse = report["text"].get(passage)
        if (not verse or verse["needsSpanReview"] or field not in ("text", "definition")
                or (field == "text" and term is not None)
                or (field == "definition" and term not in verse["terms"])):
            raise ValueError("unverified comparison target")
        if book == "romans":
            if passage not in controls:
                raise ValueError("outside the Romans control slice")
            reference = only(spanish["verses"], verse=int(passage.split(".")[-1]))
            if field == "text" and item["baseline"] != reference["tth"]:
                raise ValueError("Romans baseline changed")
        unit = (passage, field, term)
        options = [item["baseline"], item["alternative"]]
        if unit in choices or any(not isinstance(s, str) or not s.strip() for s in options) or (
                options[0].strip() == options[1].strip()):
            raise ValueError("duplicate or empty comparison")
        choices[unit] = options
    output = directory / "comparisons" / digest(batch)
    output.mkdir(mode=0o700, parents=True, exist_ok=False)
    store(output / "private-input.json", batch)
    key = {}
    for sheet in ("first", "second"):
        rows = []
        key[sheet] = {}
        for (passage, field, term), options in choices.items():
            order = ["baseline", "alternative"]
            SystemRandom().shuffle(order)
            for label, role in zip(("A", "B"), order):
                code = digest([sheet, passage, field, term, label])
                key[sheet][code] = role
                rows.append(dict(code=code, passage=passage, field=field, identity=term, label=label,
                                 wording=options[0 if role == "baseline" else 1],
                                 scores=dict.fromkeys(RUBRIC), reason=None, activeMinutes=None))
        store(output / f"{sheet}.json", dict(locale=report["locale"], rows=rows))
    store(output / "private-order.json", key)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--comparisons", type=Path)
    args = parser.parse_args()
    snapshot, books = prepare(args.directory)
    print(digest(snapshot))
    if args.comparisons:
        print(blind(args.directory, snapshot, books, json.loads(args.comparisons.read_bytes())))
