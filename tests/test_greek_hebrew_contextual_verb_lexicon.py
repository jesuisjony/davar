import pytest

from scripts.dict.contextual_verbs import verb_phrase


@pytest.mark.parametrize(
    "morph,sense,expected",
    [
        ("HC/Vhq3ms", "and he will make smoke", ("et il fera fumer", "y hará humear")),
        ("HVqp3ms", "he became sick", ("il est tombé malade", "enfermó")),
        ("HVqp3cp", "they supported", ("ils ont soutenu", "sostuvieron")),
        ("HVpp3ms", "he drove", ("il a conduit", "condujo")),
        ("HVqi1cs", "i will visit judgment", ("j’infligerai un châtiment", "impondré un castigo")),
        ("HC/Vqw3ms", "and he imposed", ("et il a imposé", "e impuso")),
        ("V-AAI-3S", "he distributed", ("il a distribué", "distribuyó")),
        ("V-IAI-3S", "was going before", ("précédait", "precedía")),
        ("V-2API-3P", "they were pierced", ("ils furent percés", "fueron perforados")),
        ("HVqp3ms", "they supported", None),
        ("HNcmsa", "he drove", None),
    ],
)
def test_lexical_verb_phrases(morph, sense, expected):
    assert verb_phrase(morph, sense) == expected
