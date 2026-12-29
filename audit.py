import csv
import json
import random
import subprocess
import sys
from collections import Counter
from pathlib import Path

from scripts.dict.build_contextual_glosses import INTERLINEAR, load_books, verses

root = Path(__file__).parent
rows = []
changed = Counter()
for nt in (False, True):
    counts = Counter()
    corpus = "NT" if nt else "OT"
    for book in load_books():
        if bool(book.get("tagnt")) != nt:
            continue
        name = book["id"]
        path = INTERLINEAR / "books" / (name + ".json")
        before = json.loads(subprocess.check_output(["git", "show", f"c72c243f8:data/dict/interlinear/books/{path.name}"]))
        after = json.loads(path.read_bytes())
        assert list(before) == list(after)
        for key in before:
            for i, (a, b) in enumerate(zip(before[key], after[key], strict=True)):
                assert (a is None) == (b is None), (name, key, i)
                if a:
                    assert a[0] == b[0] and len(a) <= len(b) <= 3 and all(b), (name, key, i, a, b)
                if a and len(a) != len(b):
                    assert (name, key, i) in {("romans", "12:9", 1), ("romans", "12:9", 2)}
                    counts["added"] += 1
                elif a != b:
                    counts["changed"] += 1
                    changed[tuple(a + b[1:])] += 1
        for verse in verses(book):
            key = f"{verse['chapter']}:{verse['verse']}"
            counts["words"] += len(verse["words"])
            if key not in after:
                continue
            for i, (word, cell) in enumerate(zip(verse["words"], after[key], strict=True)):
                if cell:
                    counts["EN"] += 1
                    if len(cell) == 3:
                        counts["FR"] += 1
                        counts["ES"] += 1
                        rows.append([corpus, name, key, str(i), word["strong"], word["morph"], *cell])
    assert counts["FR"] / counts["words"] >= .90
    print(corpus, dict(counts), f"{counts['FR']/counts['words']:.4%}")
assert len(rows) == 403197
print("All invariants passed")
if len(sys.argv) == 2:
    target = root / sys.argv[1]
    target.mkdir()
    prior = {tuple(line.split("\t")[:4]) for p in root.glob("*/sample") for line in p.read_text().splitlines()}
    eligible = [r for r in rows if tuple(r[:4]) not in prior]
    with (target / "sample").open("w") as f:
        csv.writer(f, delimiter="\t", lineterminator="\n").writerows(random.Random(int(sys.argv[1])).sample(eligible, 200))
else:
    for k, n in changed.most_common():
        print(n, *k, sep="\t")
