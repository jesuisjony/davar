import pytest

from scripts.dict.contextual_verbs import verb_phrase


@pytest.mark.parametrize(
    "morph,sense,pair",
    [
        ("V-PAP-NSM", "seeking", ("cherchant", "buscando")),
        ("V-PAP-NPM", "believing", ("croyant", "creyendo")),
        ("V-PAP-NSM", "doing", ("faisant", "haciendo")),
        ("V-PAP-NSM", "judging", ("jugeant", "juzgando")),
        ("V-PAP-NSM", "coming", ("venant", "viniendo")),
        ("V-PAI-3S", "coming", None),
        ("V-PAP-GPM", "when were eating", ("quand mangeaient", "cuando comían")),
        ("V-PAP-NSM", "are eating", None),
        ("V-FPI-3S", "will be saved", ("sera sauvé", "será salvado")),
        ("V-API-3P", "were given", ("furent donnés", "fueron dados")),
        ("V-API-3S", "were given", None),
        ("V-APN", "to be saved", ("être sauvé", "ser salvado")),
        ("V-PAN", "to be saved", None),
        ("V-AAS-3P", "they may touch", ("ils touchent", "toquen")),
        ("V-PAS-3P", "he may touch", None),
        ("HVqrmsa", "one who touches", ("celui qui touche", "el que toca")),
        ("HVqrmpc", "those who dwell", ("ceux qui habitent", "los que habitan")),
        ("HVqrmpc", "one who dwells", None),
        ("HVqj3ms", "may he live", ("qu’il vive", "que viva")),
        ("HVqh1cp", "let us go", ("allons", "vayamos")),
        ("HVqj3ms", "let us go", None),
        ("HC/Vqi3mp", "so they may know", ("afin qu’ils sachent", "para que sepan")),
        ("HVqi1cs", "will i do", ("ferai-je", "haré")),
        ("HVqi3fs", "will she say", ("dira-t-elle", "dirá")),
        ("HVqi3fs", "will we say", None),
        ("HVqp2ms", "do you know", ("sais-tu", "sabes")),
        ("HVqrmsa", "am about to send", ("je vais envoyer", "voy a enviar")),
        ("HVqrmpa", "am about to send", None),
        ("HVqv2ms", "buy", ("achète", "compra")),
        ("V-PAM-2P", "do multiply", ("multipliez", "multiplicad")),
        ("HVqv2mp", "pursue", ("poursuivez", "perseguid")),
        ("HVhv2ms/Sp1cs", "deliver me", ("délivre-moi", "líbrame")),
        ("HVhv2ms/Sp3ms", "deliver me", None),
        ("HVha", "certainly", ("certainement", "ciertamente")),
        ("HVqi2ms", "certainly", None),
        ("HR/Vqc", "by doing", ("en faisant", "haciendo")),
        ("HC/Vqw3mp", "and they put", ("et ils ont mis", "y pusieron")),
    ],
)
def test_verb_construction(morph, sense, pair):
    assert verb_phrase(morph, sense) == pair
