import pytest

from scripts.dict.contextual_verbs import verb_phrase


@pytest.mark.parametrize(
    "morph,sense,expected",
    [
        ("HC/Vqw3ms", "and he read aloud", ("et il a lu à haute voix", "y leyó en voz alta")),
        ("HVqp3ms", "he clothed", ("il a vêtu", "vistió")),
        ("HVqp3mp", "they produced", ("ils ont produit", "produjeron")),
        ("HVqp3mp", "they slept", ("ils ont dormi", "durmieron")),
        ("HVqp3ms", "he asked for", ("il a demandé", "pidió")),
        ("HVqp3fs", "she was", ("elle était", "era")),
        ("HVqi2ms", "you will be able", ("tu pourras", "podrás")),
        ("HVqi3mp", "they will be ashamed", ("ils auront honte", "tendrán vergüenza")),
        ("HVqp3ms", "he was willing", ("il a consenti", "aceptó")),
        ("HC/Vqw3mp", "and they took captive", ("et ils ont capturé", "y capturaron")),
        ("HR/Vqc/Sp3ms", "to meet him", ("le rencontrer", "encontrarlo")),
        ("HR/Vqc/Sp3mp", "to meet them", ("les rencontrer", "encontrarlos")),
        ("HR/Vqc/Sp2mp", "to meet you", ("vous rencontrer", "encontraros")),
        ("HR/Vqc/Sp3fs", "to destroy it", ("la détruire", "destruirla")),
        ("HR/Vqc", "to meet him", None),
        ("HR/Vqc/Sp3ms", "to meet them", None),
        ("V-2AAS-3S", "he may come", ("il vienne", "venga")),
        ("V-2AAS-2P", "you may see", ("vous voyiez", "veáis")),
        ("V-PAS-1S", "may be", ("sois", "sea")),
        ("V-2AAS-3S", "they may come", None),
        ("V-2AAI-3S", "he may come", None),
        ("V-APP-NSN", "having been spoken", ("ayant été dit", "habiendo sido dicho")),
        ("V-APP-ASF", "having been given", ("ayant été donnée", "habiendo sido dada")),
        ("V-RPP-APN", "written", ("écrits", "escritos")),
        ("V-PPP-ASF", "being named", ("étant nommée", "siendo nombrada")),
        ("V-2AAP-NSM", "being named", None),
        ("V-AAI-3S", "having been given", None),
        ("HVqi3ms/Sp3ms", "he found him", ("il l’a trouvé", "lo encontró")),
    ],
)
def test_extended_verb_gloss(morph, sense, expected):
    assert verb_phrase(morph, sense) == expected
