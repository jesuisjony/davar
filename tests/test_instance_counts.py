import json

from scripts.dict.instance_counts import ROOT, count_tokens


def test_published_token_counts_match_current_sources():
    counts = count_tokens(ROOT / "data")
    assert counts["H7225"] == {"total": 81, "tanakh": 51, "besorah": 30}
    assert counts["G3000"] == {"total": 21, "tanakh": 0, "besorah": 21}
    assert counts == json.loads((ROOT / "shared/instanceCounts.json").read_text())


def test_tokens_within_one_verse_are_counted_separately(tmp_path):
    def write(name, value):
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value))

    verse = {"words": [{"strong_number": "H1"}] * 2}
    write("dict/books/genesis.json", {"1": {"1": verse}})
    write("dict/books/genesis.pretty.json", {"1": {"1": verse}})
    write("delitzsch/parsed/john/1.json", [{"verses": [{"words": [{"strong": "b/H1/H2/D1"}]}]}])
    write("greek/preview/greek-sblgnt.json", {"revision": "current"})
    for revision, count in [("old", 10), ("current", 3)]:
        write(f"greek/preview/greek/releases/sblgnt/{revision}/occurrences/G00.json",
              {"G0001G": {"count": count}})
    assert count_tokens(tmp_path) == {
        "H1": {"total": 3, "tanakh": 2, "besorah": 1},
        "H2": {"total": 1, "tanakh": 0, "besorah": 1},
        "D1": {"total": 1, "tanakh": 0, "besorah": 1},
        "G0001G": {"total": 3, "tanakh": 0, "besorah": 3},
    }
