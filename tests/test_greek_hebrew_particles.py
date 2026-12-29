import pytest

from scripts.dict.contextual_particles import particle_phrase


@pytest.mark.parametrize(
    "strong,morph,sense,expected",
    [
        ("Hl", "HR/Sp2mp", "for yourselves", ("pour vous-mêmes", "para vosotros mismos")),
        ("Hl", "HR/Sp2fs", "for yourself", ("pour toi-même", "para ti misma")),
        ("Hl", "HR/Sp2fs", "for yourselves", None),
        ("H413", "HR/Sp3fs", "her to", ("à elle", "a ella")),
        ("H4480", "HR/Sp1cp", "from him", None),
        ("H854", "HR/Sp3ms", "was with him", ("était avec lui", "estaba con él")),
        ("Hc/H5973", "HC/R/Sp1cs", "and is with me", ("et est avec moi", "y está conmigo")),
        ("Hb/H8432", "HR/Ncmsc/Sp3mp", "in midst of them", ("au milieu d’eux", "en medio de ellos")),
        ("H4310", "HTi", "whom", ("qui", "a quién")),
        ("G3588", "T-DPF", "with the", ("avec les", "con las")),
        ("G4771", "P-2DP", "for you", ("pour vous", "para vosotros")),
        ("G4771", "P-2GS", "to you", None),
        ("G1438", "F-3APF", "themselves", ("elles-mêmes", "sí mismas")),
        ("G3745", "K-NPM", "as many as", ("tous ceux qui", "cuantos")),
        ("G3588", "T-VSM", "you who are", ("toi qui es", "tú que eres")),
        ("G3778", "D-NSF", "this one", ("celle-ci", "esta")),
        ("G4250", "ADV", "before", ("avant", "antes")),
        ("G1909", "PREP", "before", ("devant", "ante")),
        ("G3056", "N-DSM", "with the", None),
    ],
)
def test_particle_phrase(strong, morph, sense, expected):
    assert particle_phrase(strong, morph, sense) == expected
