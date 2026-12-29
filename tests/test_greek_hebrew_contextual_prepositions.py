import json

import pytest

from scripts.dict.build_contextual_glosses import INTERLINEAR, translate


@pytest.mark.parametrize(
    "strong,morph,en,pair",
    [
        ("H2493", "ANcmsd/Td", "dream the", ("le rêve", "el sueño")),
        ("Hk/H1697", "HR/Ncmsc/Sp2ms", "according to your word", ("selon ta parole", "según tu palabra")),
        ("Hk/H1697", "HR/Ncmsc/Sp2ms", "according to my word", None),
        ("H776", "HNcbsc/Sd", "land of towards", ("vers le pays de", "hacia la tierra de")),
        ("G5485", "N-DSF", "by grace", ("par la grâce", "por la gracia")),
        ("G5485", "N-GSF", "by grace", None),
        ("G3475", "N-DSM-P", "for Moses", ("pour Moïse", "para Moisés")),
    ],
)
def test_contextual_prepositions(strong, morph, en, pair):
    assert translate({"strong": strong, "morph": morph}, en, {}) == pair


def test_split_adverb_keeps_both_indices():
    genesis = json.loads((INTERLINEAR / "books/genesis.json").read_bytes())
    row = genesis["18:15"]
    start = row.index(["In-", "en", "en"])
    assert row[start + 1] == ["deed", "effet", "efecto"]


@pytest.mark.parametrize(
    "book,verse,index,expected",
    [
        ("colossians", "3:4", 3, ["may be revealed", "soit révélé", "sea revelado"]),
        ("revelation", "8:11", 5, ["is named", "est nommé", "es nombrado"]),
        ("genesis", "10:8", 6, ["to be", "à être", "a ser"]),
        ("chronicles2", "28:6", 10, ["all", "tous", "todos"]),
        ("numbers", "7:55", 3, ["one", "un seul", "uno solo"]),
        ("psalms", "112:1", 2, ["how blessed", "heureuse", "dichosa"]),
        ("corinthians1", "11:7", 17, ["of man", "de l’homme", "del hombre"]),
        ("corinthians1", "1:23", 8, ["to Gentiles", "aux païens", "a los gentiles"]),
        ("corinthians1", "7:5", 12, ["the", "à la", "a la"]),
        ("corinthians1", "7:5", 13, ["to prayer", "prière", "oración"]),
        ("peter1", "2:18", 6, ["the", "aux", "a los"]),
        ("peter1", "2:18", 7, ["to masters", "maîtres", "amos"]),
        ("revelation", "7:3", 11, ["until", "jusqu’à ce que", "hasta que"]),
        ("genesis", "28:16", 6, ["is Yahweh", "est YHWH", "está YHVH"]),
        ("chronicles2", "24:2", 2, ["the right", "ce qui est juste", "lo recto"]),
        ("isaiah", "55:12", 10, ["and all", "et tous les", "y todos los"]),
        ("psalms", "33:4", 1, ["is upright", "est intègre", "es recta"]),
        ("ephesians", "6:19", 5, ["may be given", "soit donnée", "sea dada"]),
        ("luke", "15:8", 1, ["what", "quelle", "qué"]),
        ("luke", "12:34", 11, ["will be", "sera", "estará"]),
        ("mark", "4:37", 8, ["were breaking", "se brisaient", "rompían"]),
        ("kings2", "4:16", 3, ["about the time", "vers cette époque", "por estas fechas"]),
        ("acts", "11:17", 13, ["on", "en", "en"]),
        ("deuteronomy", "3:8", 1, ["at the time", "à ce moment", "en el momento"]),
        ("deuteronomy", "3:8", 2, ["that", "-là", "aquel"]),
        ("deuteronomy", "2:34", 4, ["at the time", "à ce moment", "en el momento"]),
        ("deuteronomy", "2:34", 5, ["that", "-là", "aquel"]),
        ("ezekiel", "40:26", 0, ["and was steps", "et il y avait des marches", "y había escalones"]),
        ("revelation", "16:10", 23, ["for", "à cause de", "por"]),
        ("romans", "7:4", 16, ["you", "vous", "vosotros"]),
        ("thessalonians1", "1:7", 2, ["you", "vous", "vosotros"]),
        ("mark", "14:31", 8, ["You", "avec toi", "contigo"]),
        ("james", "4:15", 3, ["you", "vous", "vosotros"]),
        ("ephesians", "6:11", 8, ["you", "vous", "vosotros"]),
        ("john", "19:10", 14, ["You", "te", "te"]),
        ("mark", "9:43", 3, ["you", "te", "te"]),
        ("luke", "12:9", 7, ["will be denied", "sera renié", "será negado"]),
        ("matthew", "25:30", 8, ["the", "les", "las"]),
        ("chronicles1", "7:29", 6, ["and its daughters", "et ses villages", "y sus aldeas"]),
        ("romans", "2:1", 14, ["yourself", "toi-même", "a ti mismo"]),
    ],
)
def test_phrase_sense_at_source_position(book, verse, index, expected):
    rows = json.loads((INTERLINEAR / f"books/{book}.json").read_bytes())
    assert rows[verse][index] == expected
