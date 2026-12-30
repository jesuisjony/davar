import json

import pytest

from scripts.dict.build_contextual_glosses import INTERLINEAR, determined_adjective, greek_possessives, quantifier


@pytest.mark.parametrize(
    "strong,morph,en,pair",
    [
        ("G3956", "A-DPM", "to all", ("à tous", "a todos")),
        ("G3956", "A-GPF", "of all", ("de toutes", "de todas")),
        ("G1520", "A-NSF", "one", ("une", "una")),
        ("G1520", "A-NSF", "to one", None),
        ("G0243", "A-NPM", "others", ("autres", "otros")),
        ("H3605", "HNcmsc/Sp2mp", "all of you", ("vous tous", "todos vosotros")),
        ("H3605", "HNcmsc/Sp3mp", "all of you", None),
    ],
)
def test_quantified_forms(strong, morph, en, pair):
    assert quantifier(strong, morph, en) == pair


def test_adjective_article():
    assert determined_adjective("HTd/Aofsa", "the fourth") == ("la quatrième", "la cuarta")
    assert determined_adjective("HTd/Aomsa", "the second") == ("le deuxième", "el segundo")
    assert determined_adjective("HTd/Aampa", "a fourth") is None


def test_possessive_uses_translated_noun_and_keeps_slots():
    row = [["my"], ["church", "église", "iglesia"], ["your"], ["brothers", "frères", "hermanos"]]
    words = [{"morph": m} for m in ("P-1GS", "N-ASF", "P-2GP", "N-APM")]
    greek_possessives(words, row)
    assert row == [
        ["my", "mon", "mi"],
        ["church", "église", "iglesia"],
        ["your", "vos", "vuestros"],
        ["brothers", "frères", "hermanos"],
    ]


@pytest.mark.parametrize(
    "book,verse,index,pair",
    [
        ("ezekiel", "18:31", 13, ["nouveau", "nuevo"]),
        ("ezra", "3:12", 10, ["première", "primera"]),
        ("kings2", "25:30", 10, ["tous les", "todos los"]),
        ("genesis", "2:9", 17, ["du bien", "del bien"]),
    ],
)
def test_hebrew_noun_agreement(book, verse, index, pair):
    words = json.loads((INTERLINEAR / f"books/{book}.json").read_bytes())[verse]
    assert words[index][1:] == pair
