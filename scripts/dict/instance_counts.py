"""Rebuild the shared token index with python -m scripts.dict.instance_counts."""

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def count_tokens(data: Path) -> dict[str, dict[str, int]]:
    tanakh = Counter()
    besorah = Counter()
    for path in (data / "dict/books").glob("*.json"):
        if path.name.endswith(".pretty.json"):
            continue
        for chapter in json.loads(path.read_text()).values():
            for verse in chapter.values():
                for word in verse.get("words", []):
                    if strong := word.get("strong_number"):
                        tanakh[strong] += 1

    for path in (data / "delitzsch/parsed").glob("*/*.json"):
        if path.parent.name == "strongs":
            continue
        for chapter in json.loads(path.read_text()):
            for verse in chapter.get("verses", []):
                for word in verse.get("words", []):
                    for strong in (word.get("strong") or "").split("/"):
                        if re.fullmatch(r"[HD]\d+[a-zA-Z]?", strong):
                            besorah[strong] += 1

    preview = data / "greek/preview"
    revision = json.loads((preview / "greek-sblgnt.json").read_text())["revision"]
    shards = preview / "greek/releases/sblgnt" / revision / "occurrences"
    for path in shards.glob("*.json"):
        for strong, bucket in json.loads(path.read_text()).items():
            besorah[strong] = bucket["count"]

    return {
        key: {"total": tanakh[key] + besorah[key], "tanakh": tanakh[key], "besorah": besorah[key]}
        for key in sorted(tanakh.keys() | besorah.keys())
    }


if __name__ == "__main__":
    counts = count_tokens(ROOT / "data")
    rows = (f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"))}' for k, v in counts.items())
    (ROOT / "shared/instanceCounts.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")
