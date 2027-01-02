import pytest

from scripts.greek.lxx import OUTPUT, dictionary, equivalents, generate, hebrew_id
from scripts.greek.stable_json import read_json


@pytest.fixture(scope="module")
def words():
    return dictionary()


@pytest.mark.parametrize(
    "number,lemma,category,expected",
    [
        ("0871a", "בְּ", "prep", "Hb"),
        ("1886a", "הַ", "art", "Hd"),
        ("2050b", "וְ", "cj", "Hc"),
        ("3807a", "לְ", "prep", "Hl"),
        ("3509a", "כְּ", "prep", "Hk"),
        ("4480a", "מִ", "prep", "Hm"),
        ("1886d", "הוּא", "pron", None),
        ("1886c", "ה", "x", None),
        ("1886b", "הֲ", "ptcl", None),
        ("5921|3963a", "הוּא", "pron", None),
        ("5921|3963a", "עַל", "prep", "H5921"),
        ("5921a", "עַל", "prep", "H5921"),
        ("0175a", "אַהֲרוֹן", "noun", "H175"),
    ],
)
def test_augmented_number(words, number, lemma, category, expected):
    row = {"strongnumberx": number, "stronglemma": "", "lemma": lemma, "class": category}
    assert hebrew_id(row, words) == expected


def test_families_and_ties(words):
    rows = [
        {"strongnumberx": str(number), "greekstrong": greek}
        for number, greek in [
            (100, "G3056G"), (11, "3056"), (12, "3056"),
            (9, "G3056"), (4, "3056"), (11, "3056|1722"), (10, "3056"),
        ]
    ]
    result = equivalents(rows, words)
    assert [v["id"] for v in result["G3056"]] == ["H11", "H4", "H9", "H10", "H12"]
    assert result["G3056"][0]["count"] == 2
    assert result["G1722"] == [{"id": "H11", **words["H11"], "count": 1}]


def test_release():
    mapping = read_json(OUTPUT)
    samples = {
        "G3056": [("H1697", 668), ("H561", 10), ("H1696", 10), ("H4405", 10), ("H565", 6)],
        "G4982": [("H3467", 120), ("H4422", 30), ("H5337", 17), ("H8300", 5)],
        "G2316": [("H430", 2153), ("H3068", 223), ("H410", 142)],
        "G4102": [("H530", 16), ("H571", 5)],
    }
    for greek, expected in samples.items():
        assert [(v["id"], v["count"]) for v in mapping[greek][:len(expected)]] == expected
    for rows in mapping.values():
        assert 1 <= len(rows) <= 5
        for row in rows:
            assert row["lemma"] and row["transliteration"] and row["en"] and row["es"]
            assert row["id"] not in {"H1886", "H871"}


def test_wrong_checksum(tmp_path):
    source = tmp_path / "source.tsv"
    source.write_text("unverified")
    with pytest.raises(ValueError, match="SHA-256"):
        generate(source, tmp_path / "lxx.json")
