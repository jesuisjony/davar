import pytest

from scripts.dict.regloss_targets import suspicion


def test_relative_gerund_needs_finite_spanish_only():
    words = [{"morph": "T-NPM"}, {"morph": "V-PNP-NPM"}]
    row = [["those", "ceux", "los que"], ["entering in", "entrant", "entrando"]]
    _, hint = suspicion(words, row, 1)
    assert "Keep FR entrant" in hint and "finite verb after los que" in hint
    row[1][2] = "entran"
    assert suspicion(words, row, 1) is None


def test_adjective_uses_translated_noun_genders():
    words = [{"morph": "N-NPF"}, {"morph": "A-NPF"}]
    row = [["suspicions", "soupçons", "sospechas"], ["evil", "mauvaises", "malas"]]
    _, hint = suspicion(words, row, 1)
    assert "soupçons" in hint and "sospechas" in hint
    row[1][1] = "mauvais"
    assert suspicion(words, row, 1) is None


@pytest.mark.parametrize("cell, hint", [
    (["in net", "dans filet", "en red"], "determiner"),
    (["for the head", "pour la tête", "para la cabeza"], "idiomatic"),
    (["for a price", "pour un prix", "para un precio"], "exchange"),
])
def test_preposition_hints(cell, hint):
    _, focus = suspicion([{"morph": "HR/Ncfsa"}], [cell], 0)
    assert hint in focus


def test_blessing_before_name():
    words = [{"morph": "HVqsmsa"}, {"morph": "HNp"}]
    row = [["be blessed", "sois béni", "bendito seas"], ["Yahweh", "YHWH", "YHVH"]]
    _, hint = suspicion(words, row, 0)
    assert "third person" in hint
    row[1] = None
    assert suspicion(words, row, 0) is None


@pytest.mark.parametrize("fr", ["à cause de", "dans chaque", "avec tous", "à Dieu", "et à partir de"])
def test_article_scan_excludes_fixed_phrases_determiners_and_names(fr):
    assert suspicion([{"morph": "HR/Ncmsa"}], [["in", fr, "en"]], 0) is None


def test_pronoun_before_infinitive_needs_role_check():
    words = [{"morph": "P-APM"}, {"morph": "V-PAN"}]
    row = [["them", "les", "los"], ["to obey", "obéir", "obedecer"]]
    assert "infinitive" in suspicion(words, row, 0)[1]
