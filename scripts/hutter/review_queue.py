"""Read-only triage. No comparison here establishes a printed reading."""
import argparse
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from scripts.hutter import dispositions as disp
from scripts.hutter.audit_transcription import ROOT, SOURCE, LEDGER, audit, letters, read, verses


def differences(first, second):
    if not second:
        return []
    a, b = (unicodedata.normalize("NFD", text) for text in (first, second))
    if letters(a) != letters(b):
        return ["consonants"]
    changes = []
    if re.findall("[א-ת]+", strip_marks(a)) != re.findall("[א-ת]+", strip_marks(b)):
        changes.append("boundaries")
    if pointed(a) != pointed(b):
        changes.append("marks")
    if re.sub("[א-ת]", "", strip_marks(a)) != re.sub("[א-ת]", "", strip_marks(b)):
        changes.append("punctuation_or_spacing")
    return changes or (["other"] if a != b else [])


def pointed(text):
    return "".join(c for c in text if "א" <= c <= "ת" or unicodedata.combining(c))


def strip_marks(text):
    return "".join(c for c in text if not unicodedata.combining(c))


def build(cache=None):
    report = audit()
    index = read(ROOT / disp.IMAGE_INDEX)
    pages = {}
    queue = []
    pending = defaultdict(list)
    blocked = defaultdict(list)
    for f in report["findings"]:
        keys = sorted(disp.image_key(p) for p in f["page_images"])
        for key in keys:
            pages[key] = index["files"][key]["sha256"]
        ref = (f["book"], f["chapter"], f["verse"])
        if f["status"] == "blocked":
            blocked[ref].append(f["finding_id"])
        if f["status"] != disp.REQUIRES_REVIEW:
            continue
        pending[ref].append(f["finding_id"])
        queue.append({k: f[k] for k in ("book", "chapter", "verse", "finding_id", "text_sha256",
                                       "error_class", "crops", "status")} | {
            "pages": keys, "differences": differences(f["current_text"], f.get("suspected_corrected_transcription"))})
    verified = []
    if cache:
        for key, digest in sorted(pages.items()):
            path = cache / key
            if path.is_file():
                if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                    raise ValueError(f"Stale page: {key}")
                verified.append(key)
    unresolved = []
    books = {}
    for book in report["books"]:
        source = dict(verses(read(ROOT / SOURCE / f"{book}.json")))
        mapped = read(ROOT / f"data/hutter/strong_mappings/{book}.json")
        methods = Counter()
        start = len(unresolved)
        for chapter in mapped["chapters"]:
            for verse in chapter["verses"]:
                key = (chapter["chapter"], verse["verse"])
                if source.pop(key)["text_nikud"] != verse["hebrew"]:
                    raise ValueError(f"Stale mapping: {book} {key}")
                for position, word in enumerate(verse["words"], 1):
                    methods[word["mapping_method"]] += 1
                    if not word.get("strong"):
                        unresolved.append({"book": book, "reference": key, "position": position,
                                           "form": letters(word["text"]), "evidence": word["mapping_evidence"],
                                           "blocked_findings": blocked.get((book, *key), []),
                                           "pending_findings": pending.get((book, *key), [])})
        if source:
            raise ValueError(f"Missing mapped verses: {book}")
        books[book] = {"methods": methods, "unresolved": len(unresolved) - start}
    queue.sort(key=lambda row: (row["error_class"] == "ocr_disagreement", row["book"],
                                row["chapter"], row["verse"], row["finding_id"]))
    corrections = read(ROOT / LEDGER)["corrections"]
    for row in corrections:
        disp.require_indexed(index["files"], row["source_image"], row["source_image_sha256"])
    return {"dataset": index["dataset"], "revision": index["revision"], "pages": pages,
            "verified_files": verified, "prior_corrections": Counter(r["review_status"] for r in corrections),
            "summary": disp.summarize(report["findings"], disp.load_dispositions(ROOT)[0]),
            "review": queue, "mapping_snapshot": books, "unresolved": unresolved}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path)
    print(json.dumps(build(parser.parse_args().cache), sort_keys=True, ensure_ascii=False))
