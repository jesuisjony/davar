import pytest

from scripts.dict.contextual_verbs import verb_phrase


@pytest.mark.parametrize(
    "morph,sense,expected",
    [
        ("HC/Vqq3cp", "and they will come", ("et ils viendront", "y vendrán")),
        ("HC/Vqw3mp", "and they did", ("et ils ont fait", "e hicieron")),
        ("HVqi1cs", "i will not hear", ("je n’entendrai pas", "no oiré")),
        ("HVqi2mp", "you will see", ("vous verrez", "veréis")),
        ("HVqi2ms", "you will see", ("tu verras", "verás")),
        ("HVqp3fs", "she has come", ("elle est venue", "ha venido")),
        ("V-2AAP-NPF", "having come", ("étant venues", "habiendo venido")),
        ("V-AAP-NSM", "having brought up", ("ayant fait monter", "habiendo subido")),
        ("V-IAI-3S", "he was speaking", ("il parlait", "hablaba")),
        ("V-FPI-3P", "they will be saved", ("ils seront sauvés", "serán salvados")),
        ("V-PAI-2P", "you eat", ("vous mangez", "coméis")),
        ("V-PAI-3S", "he knows", ("il sait", "sabe")),
        ("HVqi3ms", "he will become", ("il deviendra", "llegará a ser")),
        ("V-2AAP-NSM", "having become", ("étant devenu", "habiendo llegado a ser")),
        ("HC/Vqw3fs", "and she arose", ("et elle s’est levée", "y se levantó")),
        ("HVqp3mp", "they stood", ("ils se sont tenus debout", "se mantuvieron en pie")),
        ("V-AAP-NPM", "having turned", ("s’étant tournés", "habiéndose girado")),
        ("HVqp3ms/Sp2fs", "he has sent you", ("il t’a envoyée", "te ha enviado")),
        ("HVqp3ms/Sp3fp", "he saw them", ("il les a vues", "las vio")),
        ("HVqp3ms/Sp1cp", "he answered us", ("il nous a répondu", "nos respondió")),
        ("HVqp3ms/Sp3ms", "he brought him", ("il l’a amené", "lo trajo")),
        ("HVqp1cs/Sp3ms", "i threw it", ("je l’ai jeté", "lo lancé")),
        ("HVqi3ms/Sp2mp", "he will not hear you", ("il ne vous entendra pas", "no os oirá")),
        ("HVqp3mp", "they were afraid", ("ils avaient peur", "tenían miedo")),
        ("V-PAI-1S", "i am able", ("je peux", "puedo")),
        ("HVqp3ms", "he sent you", None),
        ("V-2AAI-3S", "they took", None),
        ("HNcmsa", "to give", None),
        ("HVqi1cs", "i will go away", None),
    ],
)
def test_verb_phrase(morph, sense, expected):
    assert verb_phrase(morph, sense) == expected
