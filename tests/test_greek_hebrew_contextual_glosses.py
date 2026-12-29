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
        ("Hc/H1121", "HC/Ncmpc", "and sons of", ("et fils de", "e hijos de")),
    ],
)
def test_contextual_form(entries, strong, morph, en, expected):
    assert translate({"strong": strong, "morph": morph}, en, entries) == expected


def test_contextual_books_preserve_word_positions():
    john = json.loads((INTERLINEAR / "books/john.json").read_bytes())
    genesis = json.loads((INTERLINEAR / "books/genesis.json").read_bytes())
    assert john["1:3"][3] == ["came into being", "vinrent à l’existence", "llegaron a existir"]
    assert john["1:3"][7] == ["came into being", "vint à l’existence", "llegó a existir"]
    assert genesis["1:2"][10] == ["was hovering", "planait", "se movía"]
    assert genesis["1:5"][-1] is None
