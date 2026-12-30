import csv
import re
from pathlib import Path

with Path(__file__).with_suffix(".tsv").open(encoding="utf-8") as source:
    NAMES = {
        (strong, row["en"]): (row["fr"], row["es"], row["usage"])
        for row in csv.DictReader(source, delimiter="\t")
        for strong in row["strong"].split()
    }

PREFIXES = {
    "": ("", ""),
    "son of": ("fils de ", "hijo de "),
    "than": ("que ", "que "),
    "after": ("après ", "después de "),
    "for": ("pour ", "para "),
    "to": ("à ", "a "),
    "in": ("en ", "en "),
    "at": ("à ", "en "),
    "on": ("sur ", "sobre "),
    "against": ("contre ", "contra "),
    "with": ("avec ", "con "),
    "like": ("comme ", "como "),
    "by": ("par ", "por "),
    "towards": ("vers ", "hacia "),
    "o": ("ô ", "oh "),
    "of": ("de ", "de "),
    "from": ("de ", "de "),
    "belongs to": ("appartient à ", "pertenece a "),
    "belong to": ("appartiennent à ", "pertenecen a "),
    "belonged to": ("appartenait à ", "pertenecía a "),
}


COPULAS = {
    "am": ("suis", "soy", "estoy"),
    "is": ("est", "es", "está"),
    "are": ("sont", "son", "están"),
    "was": ("était", "era", "estaba"),
    "were": ("étaient", "eran", "estaban"),
}


def proper_name(morph):
    return re.search(r"(?:^[AH]|/)Np(?:/Sd)?$|^N-.+-P$", morph)


def joined_name(left_word, right_word, left_en, right_en):
    if not left_en.endswith("-") or not right_en.startswith("-"):
        return
    if not all(proper_name(word["morph"]) for word in (left_word, right_word)):
        return
    if left_word["strong"].split("/")[-1] == right_word["strong"]:
        return right_en[1:]


def name_phrase(strong, morph, en):
    if not proper_name(morph):
        return
    phrase = en.removesuffix(" towards")
    prefix, _, name = phrase.rpartition(" ")
    entry = NAMES.get((strong.split("/")[-1], name))
    if not entry:
        return
    fr, es, usage = entry
    prep = prefix.lower().split()
    conjunction = prep[:1] == ["and"]
    if conjunction:
        prep.pop(0)
    copula = COPULAS.get(prep[0]) if prep else None
    if copula:
        verb = prep.pop(0)
        if not prep and (verb == "are" or name == "Yahweh"):
            return
    if prep and prep[-1] == "the":
        if name == "Millo":
            usage = "masculine"
        if usage in {"masculine", "plural"}:
            prep.pop()
    if phrase != en:
        if prep or copula or not morph.endswith("/Sd"):
            return
        prep.append("towards")
    key = " ".join(prep)
    if key not in PREFIXES:
        return
    pf, pe = PREFIXES[key]
    if key == "in" and usage == "city":
        pf = "à "
    if usage == "country":
        if key == "to":
            pf = "en "
        elif key not in {"of", "from", "in"}:
            fr = ("l’" if fr.startswith(("É", "A")) else "la ") + fr
    if usage in {"masculine", "plural"}:
        if key == "in":
            pf = "au " if name == "Lebanon" else "dans "
        if pf != "au ":
            fr = ("les " if usage == "plural" else "le ") + fr
        if name != "Lebanon":
            es = ("los " if usage == "plural" else "el ") + es
    if pf.endswith("de ") and re.match("[AEIOUÉ]|Hébron", fr):
        pf = pf[:-3] + "d’"
    fr = (pf + fr).replace("de le ", "du ").replace("de les ", "des ")
    fr = fr.replace("à le ", "au ").replace("à les ", "aux ")
    es = re.sub(r"\b(de|a) el ", r"\1l ", pe + es)
    if copula:
        if key not in {"", "in", "at", "from", "like", "of"}:
            return
        vf, identity, location = copula
        fr = vf + " " + fr
        es = (location if key in {"in", "at"} else identity) + " " + es
    if conjunction:
        return "et " + fr, ("e " if re.match(r"h?i(?![aeiou])", es, re.I) else "y ") + es
    return fr, es
