import pytest

from scripts.dict.contextual_names import name_phrase


@pytest.mark.parametrize(
    "strong,morph,en,expected",
    [
        ("Hb/H3390", "AR/Np", "is in Jerusalem", ("est à Jérusalem", "está en Jerusalén")),
        ("Hb/H3844", "HRd/Np", "was in Lebanon", ("était au Liban", "estaba en Líbano")),
        ("Hm/H4714", "HR/Np", "was from Egypt", ("était d’Égypte", "era de Egipto")),
        ("Hc/Hm/H3068", "HC/R/Np", "and is from Yahweh", ("et est de YHWH", "y es de YHVH")),
        ("H2275", "HNp", "is Hebron", ("est Hébron", "es Hebrón")),
        ("H663", "HNp/Sd", "Aphek towards", ("vers Aphek", "hacia Afec")),
        ("G1324", "N-NSM-P", "Didymus", ("Didyme", "Dídimo")),
        ("G5376K", "N-GSM-P", "Philippi", ("Philippes", "Filipos")),
        ("H7586", "HNp", "are Saul", None),
        ("H663", "HNp", "Aphek towards", None),
        ("H2275", "HNp", "is Aphek", None),
    ],
)
def test_names_in_context(strong, morph, en, expected):
    assert name_phrase(strong, morph, en) == expected
