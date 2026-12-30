import json

import pytest

from scripts.dict.build_contextual_glosses import INTERLINEAR, translate


@pytest.fixture(scope="module")
def entries():
    return json.loads((INTERLINEAR / "entries.json").read_bytes())


@pytest.mark.parametrize(
    "strong,morph,en,expected",
    [
        ("G2424G", "N-GSM-P", "of Jesus", ("de Jésus", "de Jesús")),
        ("G2316", "N-DSM-T", "to God", ("à Dieu", "a Dios")),
        ("G2036", "V-2AAI-3P", "they said", ("ils dirent", "dijeron")),
        ("G4771", "P-2DS", "to you", ("à toi", "a ti")),
        ("G4771", "P-2DP", "to you", ("à vous", "a vosotros")),
        ("G4771", "P-2GS", "to you", None),
        ("G2036", "V-2AAI-3P", "they replied", None),
        ("H3027", "HNcbsc/Sp3ms", "his hand", ("sa main", "su mano")),
        ("H3027", "HNcbsc/Sp1cp", "our hand", ("notre main", "nuestra mano")),
        ("H3027", "HNcbsc/Sp1cp", "his hand", None),
        ("H5973", "HR/Sp1cs", "with me", ("avec moi", "conmigo")),
        ("H413", "HR/Sp3ms", "to him", ("à lui", "a él")),
        ("H413", "HR/Sp3ms", "to them", None),
        ("Hl", "HR/Sp1cs", "belongs to me", ("m’appartient", "me pertenece")),
        ("H8478", "HR/Sp3ms", "in place of him", ("à la place de lui", "en lugar de él")),
        ("H4480", "HR/Sp1cp", "from him", None),
        ("Hc/H1121", "HC/Ncmpc", "and sons of", ("et fils de", "e hijos de")),
    ],
)
def test_contextual_form(entries, strong, morph, en, expected):
    assert translate({"strong": strong, "morph": morph}, en, entries) == expected


def test_contextual_books_preserve_word_positions():
    john = json.loads((INTERLINEAR / "books/john.json").read_bytes())
    genesis = json.loads((INTERLINEAR / "books/genesis.json").read_bytes())
    for position in (3, 6, 15):
        assert john["1:1"][position] == ["the", "la", "la"]
    assert john["1:3"][3] == ["came into being", "vinrent à l’existence", "llegaron a existir"]
    assert john["1:3"][7] == ["came into being", "vint à l’existence", "llegó a existir"]
    assert genesis["1:2"][10] == ["was hovering", "planait", "se movía"]
    assert genesis["1:5"][-1] is None


@pytest.mark.parametrize(
    "strong,morph,en,expected",
    [
        ("G2889", "N-DSM", "world", ("monde", "mundo")),
        ("G2889", "N-DSM", "of world", None),
        ("H1121", "HNcmpc/Sp3ms", "his sons", ("ses fils", "sus hijos")),
        ("H1121", "HNcmpc/Sp3ms", "my sons", None),
        ("H8141", "HNcfsc/Sp1cp", "our year", ("notre année", "nuestro año")),
        ("Hd/H376", "HTd/Ncmpa", "the men", ("les hommes", "los hombres")),
        ("Hb/H3027", "HR/Ncbsc/Sp3ms", "in his hand", ("dans sa main", "en su mano")),
        ("H6440", "HR/Ncbpc/Sp2mp", "before you", ("devant vous", "ante vosotros")),
        ("H7969", "HAcfsa", "three", ("trois", "tres")),
        ("G0040G", "A-APF", "holy", ("saintes", "santas")),
    ],
)
def test_inflection(entries, strong, morph, en, expected):
    assert translate({"strong": strong, "morph": morph}, en, entries) == expected


def test_contextual_followup_passages():
    john = json.loads((INTERLINEAR / "books/john.json").read_bytes())
    genesis = json.loads((INTERLINEAR / "books/genesis.json").read_bytes())
    for verse in [john["1:10"], genesis["1:10"], genesis["2:1"]]:
        assert all(word and len(word) == 3 for word in verse)
    assert john["1:10"][9][1:] == ["vint à l’existence", "llegó a existir"]
    assert john["1:10"][15][1:] == ["reconnut", "reconoció"]
    assert genesis["2:1"][4][1:] == ["leur armée", "su ejército"]


@pytest.mark.parametrize(
    "book,verse,index,expected",
    [
        ("revelation", "18:10", 25, ["the", "le", "el"]),
        ("mark", "11:2", 5, ["the", "le", "la"]),
        ("matthew", "15:28", 22, ["the", "l’", "la"]),
        ("romans", "2:20", 7, ["the", "la", "el"]),
        ("john", "1:1", 3, ["the", "la", "la"]),
        ("acts", "1:16", 4, ["the", "l’", "la"]),
        ("acts", "10:47", 1, ["the", "l’", "el"]),
        ("acts", "14:15", 30, ["the", "la", "el"]),
        ("mark", "5:15", 15, ["the", "la", "la"]),
        ("matthew", "23:2", 2, ["the", "le", "el"]),
        ("corinthians1", "1:17", 15, ["the", "la", "la"]),
    ],
)
def test_adjacent_articles(book, verse, index, expected):
    rows = json.loads((INTERLINEAR / f"books/{book}.json").read_bytes())
    assert rows[verse][index] == expected


def test_split_conjunction_preserves_both_positions():
    genesis = json.loads((INTERLINEAR / "books/genesis.json").read_bytes())
    assert genesis["10:9"][6:8] == [
        ["for", "pour", "por"],
        ["this reason", "cette raison", "esta razón"],
    ]


def test_contextual_lord_in_romans():
    romans = json.loads((INTERLINEAR / "books/romans.json").read_bytes())
    assert romans["14:6"][9] == ["to Lord", "au Seigneur", "al Señor"]


def test_contextual_agreement_and_fragments():
    def verse(book, reference):
        return json.loads((INTERLINEAR / f"books/{book}.json").read_bytes())[reference]

    assert verse("genesis", "11:25")[6:8] == [
        ["nine", "neuf", "nueve"],
        ["plus ten", "plus dix", "más diez"],
    ]
    assert verse("luke", "2:41")[11:13] == [
        ["of the", "de la", "de la"],
        ["Passover", "Pâque", "Pascua"],
    ]
    assert verse("luke", "1:56")[5] == ["about", "environ", "aproximadamente"]
    assert verse("luke", "11:41")[8] == ["clean", "pures", "limpias"]
    assert verse("ezekiel", "48:20")[0] == ["all", "toute", "toda"]
    assert verse("joshua", "9:21")[9] == ["for all", "pour toute", "para toda"]


def test_qere_preserves_written_slot_and_following_words():
    genesis = json.loads((INTERLINEAR / "books/genesis.json").read_bytes())
    verse = genesis["13:3"]
    assert verse[11] is None
    assert verse[12] == ["his tent", "sa tente", "su tienda"]
    assert [token[0] for token in verse[13:17]] == ["at the beginning", "between", "Beth-", "el"]


@pytest.mark.parametrize(
    "book,verse,index,expected",
    [
        ("jeremiah", "7:31", 4, ["est dans la vallée de", "está en el valle de"]),
        ("joshua", "2:24", 12, ["tous les", "todos los"]),
        ("revelation", "11:14", 6, ["le", "el"]),
        ("genesis", "47:17", 12, ["et pour le bétail de", "y para el ganado de"]),
        ("kings2", "16:3", 1, ["dans le chemin de", "en el camino de"]),
        ("kings2", "3:25", 22, ["et ils l’ont entourée", "y la rodearon"]),
        ("romans", "3:24", 3, ["sa", "su"]),
        ("timothy1", "4:7", 2, ["profanes", "profanos"]),
    ],
)
def test_contextual_agreement(book, verse, index, expected):
    rows = json.loads((INTERLINEAR / f"books/{book}.json").read_bytes())
    assert rows[verse][index][1:] == expected


@pytest.mark.parametrize(
    "book,verse,index,expected",
    [
        ("genesis", "32:12", 11, ["he should come", "il vienne", "venga"]),
        ("isaiah", "58:7", 9, ["you will see", "tu vois", "ves"]),
        ("psalms", "13:3", 1, ["when", "quand", "cuándo"]),
        ("exodus", "34:1", 20, ["which", "que", "que"]),
        ("samuel2", "13:1", 2, ["thus", "cela", "esto"]),
        ("exodus", "9:14", 16, ["is like me", "personne comme moi", "nadie como yo"]),
        ("joshua", "4:6", 12, ["these", "ces", "estas"]),
        ("joshua", "23:14", 32, ["one", "seule", "sola"]),
        ("deuteronomy", "2:20", 2, ["it was regarded", "il fut considéré", "fue considerada"]),
        ("jeremiah", "26:16", 6, ["and to", "et à", "y a"]),
        ("matthew", "20:18", 9, ["will be betrayed", "sera livré", "será entregado"]),
        ("luke", "23:47", 4, ["that", "ce qui", "lo que"]),
        ("romans", "11:36", 14, ["to", "pour", "por"]),
        ("romans", "12:9", 0, ["the", "l’", "el"]),
        ("romans", "12:9", 1, ["Let love be", "amour", "amor"]),
        ("romans", "12:9", 2, ["unfeigned", "soit sincère", "sea sincero"]),
    ],
)
def test_gloss_in_clause(book, verse, index, expected):
    rows = json.loads((INTERLINEAR / f"books/{book}.json").read_bytes())
    assert rows[verse][index] == expected
