import pytest

from scripts.dict.contextual_verbs import verb_phrase


@pytest.mark.parametrize(
    "morph,sense,expected",
    [
        ("V-AAI-3S", "gave", ("a donné", "dio")),
        ("V-2AAI-3P", "went out", ("sont sortis", "salieron")),
        ("V-RAI-3S", "has drawn near", ("s’est approché", "se ha acercado")),
        ("V-PAI-3P", "say", ("disent", "dicen")),
        ("V-PAI-1S", "i exhort", ("j’exhorte", "exhorto")),
        ("V-FAI-3S", "will give", ("donnera", "dará")),
        ("V-IAI-3P", "they had", ("ils avaient", "tenían")),
        ("V-IAI-3P", "were seeking", ("cherchaient", "buscaban")),
        ("V-2AAM-2S", "do give", ("donne", "da")),
        ("V-ADM-2P", "do greet", ("saluez", "saludad")),
        ("HVqrmsa", "was standing", ("se tenait debout", "se mantenía en pie")),
        ("HVqrmpa", "are coming", ("viennent", "vienen")),
        ("HVpv2mp", "bless", ("bénissez", "bendecid")),
        ("HC/Vqv2ms", "and go", ("et va", "y ve")),
        ("V-AAI-3S", "do give", None),
        ("V-2AAS-3S", "gave", None),
        ("V-PAI-3P", "abides", None),
        ("HVqrmsa", "are coming", None),
        ("HVpv2mp/Sp3ms", "bless him", None),
    ],
)
def test_finite_gloss(morph, sense, expected):
    assert verb_phrase(morph, sense) == expected
