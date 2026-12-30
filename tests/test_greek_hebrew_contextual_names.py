import pytest

from scripts.dict.contextual_names import joined_name, name_phrase


@pytest.mark.parametrize(
    "strong,morph,en,expected",
    [
        ("Hm/H3478", "HR/Np", "from Israel", ("d’Israël", "de Israel")),
        ("Hc/Hm/H3389", "HC/R/Np", "and from Jerusalem", ("et de Jérusalem", "y de Jerusalén")),
        ("H4714", "HNp/Sd", "Egypt towards", ("vers l’Égypte", "hacia Egipto")),
        ("Hd/H3383", "HTd/Np/Sd", "the Jordan towards", ("vers le Jourdain", "hacia el Jordán")),
        ("Hc/H8480", "HC/Np", "and Tahath", ("et Tachath", "y Tahat")),
        ("H8480", "HR", "Tahath", None),
        ("H1008", "HNp", "Tahath", None),
        ("G2424G", "N-GSM-P", "from Jesus", ("de Jésus", "de Jesús")),
    ],
)
def test_name_phrase(strong, morph, en, expected):
    assert name_phrase(strong, morph, en) == expected


def test_split_name_preserves_both_positions():
    left = {"strong": "Hm/H1008", "morph": "HR/Np"}
    right = {"strong": "H1008", "morph": "HNp"}
    assert joined_name(left, right, "from Beth-", "-el") == "el"
    assert name_phrase(**left, en="from Beth-") == ("de Béth-", "de Bet-")
    assert name_phrase(**right, en="-el") == ("el", "el")
    assert joined_name(left, {**right, "strong": "H410"}, "from Beth-", "-el") is None
