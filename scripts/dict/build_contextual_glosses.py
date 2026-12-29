import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

from scripts.books import load_books
from scripts.greek.parse_tagnt import parse_tagnt_line

DATA = Path(__file__).resolve().parents[2] / "data"
INTERLINEAR = DATA / "dict/interlinear"
REVISION = "5de0a47f35f0fc13dfe1430d104e5db8a4285f9c"
BASE = f"https://raw.githubusercontent.com/STEPBible/STEPBible-Data/{REVISION}"
GREEK = "TAGNT {} - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt"
HEBREW = "TAHOT {} - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt"
HEBREW_REF = re.compile(r"(\w{3})\.(\d+)\.(\d+)(?:\((\d+)\.(\d+)\))?#(\d+)=[LQ]")
CONSONANTS = re.compile("[^א-ת]")

REVIEWED_EN = {
    ("genesis", 1, 1, 1): "In the beginning",
    ("genesis", 1, 1, 2): "created",
}
REVIEWED_FR_ES = {
    ("genesis", 1, 1, 1): ("Au commencement", "En el principio"),
    ("genesis", 1, 2, 2): ("était", "estaba"),
    ("genesis", 1, 2, 3): ("informe", "sin forma"),
    ("genesis", 1, 2, 4): ("et vide", "y vacía"),
    ("genesis", 1, 2, 5): ("et les ténèbres", "y las tinieblas"),
    ("genesis", 1, 2, 6): ("étaient sur", "estaban sobre"),
    ("genesis", 1, 2, 7): ("la surface de", "la superficie de"),
    ("genesis", 1, 2, 8): ("l’abîme", "el abismo"),
    ("genesis", 1, 2, 9): ("et l’Esprit de", "y el Espíritu de"),
    ("genesis", 1, 2, 11): ("planait", "se movía"),
    ("genesis", 1, 2, 13): ("la surface de", "la superficie de"),
    ("genesis", 1, 3, 3): ("que soit", "sea"),
    ("genesis", 1, 3, 4): ("la lumière", "la luz"),
    ("genesis", 1, 4, 6): ("elle était bonne", "era buena"),
    ("genesis", 1, 4, 7): ("et il sépara", "y separó"),
    ("genesis", 1, 4, 12): ("les ténèbres", "las tinieblas"),
    ("genesis", 1, 5, 1): ("et il appela", "y llamó"),
    ("genesis", 1, 5, 3): ("la lumière", "a la luz"),
    ("genesis", 1, 5, 5): ("et les ténèbres", "y a las tinieblas"),
    ("genesis", 1, 5, 6): ("il appela", "llamó"),
    ("john", 1, 1, 1): ("Dans", "En"),
    ("john", 1, 1, 5): ("Parole", "Palabra"),
    ("john", 1, 1, 8): ("Parole", "Palabra"),
    ("john", 1, 1, 17): ("Parole", "Palabra"),
    ("john", 1, 2, 1): ("Elle", "Ella"),
    ("john", 1, 2, 3): ("au", "en el"),
    ("john", 1, 3, 1): ("Toutes choses", "Todas las cosas"),
    ("john", 1, 3, 3): ("elle", "ella"),
    ("john", 1, 3, 4): ("vinrent à l’existence", "llegaron a existir"),
    ("john", 1, 3, 6): ("sans", "sin"),
    ("john", 1, 3, 7): ("elle", "ella"),
    ("john", 1, 3, 8): ("vint à l’existence", "llegó a existir"),
    ("john", 1, 3, 9): ("pas même", "ni siquiera"),
    ("john", 1, 3, 10): ("une seule chose", "una sola cosa"),
    ("john", 1, 3, 11): ("qui", "que"),
    ("john", 1, 3, 12): ("est venue à l’existence", "ha llegado a existir"),
    ("john", 1, 4, 1): ("En", "En"),
    ("john", 1, 4, 2): ("elle", "ella"),
    ("john", 1, 4, 9): ("la", "la"),
    ("john", 1, 4, 11): ("des", "de los"),
    ("john", 1, 4, 12): ("hommes", "hombres"),
    ("john", 1, 5, 2): ("la", "la"),
    ("john", 1, 5, 5): ("les", "las"),
    ("john", 1, 5, 6): ("ténèbres", "tinieblas"),
    ("john", 1, 5, 7): ("brille", "brilla"),
    ("john", 1, 5, 9): ("les", "las"),
    ("john", 1, 5, 10): ("ténèbres", "tinieblas"),
    ("john", 1, 5, 11): ("la", "la"),
    ("john", 1, 5, 13): ("ont saisie", "comprendieron"),
}
VERBS = {
    ("G1510", "V-IAI-3S", "was"): ("était", "era"),
    ("G1510", "V-IAI-3P", "were"): ("étaient", "eran"),
    ("G1510", "V-PAI-1S", "am"): ("suis", "soy"),
    ("G1510", "V-PAI-2S", "are"): ("es", "eres"),
    ("G1510", "V-PAI-3S", "is"): ("est", "es"),
    ("G1510", "V-PAI-1P", "are"): ("sommes", "somos"),
    ("G1510", "V-PAI-2P", "are"): ("êtes", "sois"),
    ("G1510", "V-PAI-3P", "are"): ("sont", "son"),
    ("G1510", "V-FDI-3S", "will be"): ("sera", "será"),
    ("G1510", "V-FDI-3P", "will be"): ("seront", "serán"),
    ("G1510", "V-PAI-3S", "there is"): ("il y a", "hay"),
    ("G1510", "V-IAI-3S", "there was"): ("il y avait", "había"),
    ("G1510", "V-PAI-3P", "there are"): ("il y a", "hay"),
    ("G1325", "V-API-3S", "was given"): ("fut donné", "fue dado"),
    ("G2046", "V-API-3S", "it was said"): ("il fut dit", "se dijo"),
    ("H1254", "HVqp3ms", "he created"): ("créa", "creó"),
    ("H559", "HVqp3ms", "he said"): ("dit", "dijo"),
    ("H559", "HVqp3ms", "he says"): ("dit", "dice"),
    ("H559", "HC/Vqw3ms", "and he said"): ("et il dit", "y dijo"),
    ("H559", "HC/Vqw3mp", "and they said"): ("et ils dirent", "y dijeron"),
    ("H1961", "HC/Vqw3ms", "and there was"): ("et il y eut", "y hubo"),
    ("H1961", "HVqp3fs", "it was"): ("était", "era"),
}
SENSES = {
    ("G1722", "in"): ("dans", "en"),
    ("G1722", "with"): ("avec", "con"),
    ("G1722", "among"): ("parmi", "entre"),
    ("G4314", "with"): ("auprès de", "con"),
    ("G4314", "to"): ("vers", "a"),
    ("G4314", "for"): ("pour", "para"),
    ("G2532", "also"): ("aussi", "también"),
    ("G1161", "however"): ("cependant", "sin embargo"),
    ("G1161", "then"): ("alors", "entonces"),
    ("G1063", "for"): ("car", "pues"),
    ("G3756", "not"): ("pas", "no"),
    ("H3389", "in jerusalem"): ("à Jérusalem", "en Jerusalén"),
    ("H776", "in land of"): ("dans le pays de", "en la tierra de"),
    ("H776", "in the land"): ("dans le pays", "en la tierra"),
    ("H4057", "in the wilderness"): ("dans le désert", "en el desierto"),
    ("H5892", "in the city"): ("dans la ville", "en la ciudad"),
    ("H1004", "in house of"): ("dans la maison de", "en la casa de"),
    ("H3027", "in hand of"): ("dans la main de", "en la mano de"),
    ("H3117", "in days of"): ("aux jours de", "en los días de"),
    ("H5869", "in eyes of"): ("aux yeux de", "a los ojos de"),
    ("H8064", "the heavens"): ("les cieux", "los cielos"),
    ("H776", "the earth"): ("la terre", "la tierra"),
    ("H776", "the land"): ("le pays", "la tierra"),
    ("H4325", "the waters"): ("les eaux", "las aguas"),
    ("H5921", "over"): ("au-dessus de", "sobre"),
    ("H853", "and"): ("et", "y"),
}
ARTICLES = {
    "the": [("le", "el"), ("la", "la"), ("les", "los"), ("les", "las")],
    "of the": [("du", "del"), ("de la", "de la"), ("des", "de los"), ("des", "de las")],
    "to the": [("au", "al"), ("à la", "a la"), ("aux", "a los"), ("aux", "a las")],
}


PRONOUNS = {
    "1cs": ("me", "moi", "mí"),
    "2ms": ("you", "toi", "ti"),
    "2fs": ("you", "toi", "ti"),
    "3ms": ("him", "lui", "él"),
    "3fs": ("her", "elle", "ella"),
    "1cp": ("us", "nous", "nosotros"),
    "2mp": ("you", "vous", "vosotros"),
    "2fp": ("you", "vous", "vosotras"),
    "3mp": ("them", "eux", "ellos"),
    "3fp": ("them", "elles", "ellas"),
}
PREPOSITIONS = {
    "to": ("à", "a"),
    "for": ("pour", "para"),
    "on": ("sur", "sobre"),
    "with": ("avec", "con"),
    "against": ("contre", "contra"),
    "from": ("de", "de"),
    "in": ("en", "en"),
}
POSSESSIVES = {
    "1cs": ("my", "mon", "ma", "mi"),
    "2ms": ("your", "ton", "ta", "tu"),
    "2fs": ("your", "ton", "ta", "tu"),
    "3ms": ("his", "son", "sa", "su"),
    "3fs": ("her", "son", "sa", "su"),
    "1cp": ("our", "notre", "notre", "nuestro"),
    "2mp": ("your", "votre", "votre", "vuestro"),
    "2fp": ("your", "votre", "votre", "vuestro"),
    "3mp": ("their", "leur", "leur", "su"),
    "3fp": ("their", "leur", "leur", "su"),
}
FEMININE = {"H517", "H776", "H802", "H1004", "H1323", "H1697", "H3027", "H5315"}
MASCULINE = {"H1", "H430", "H1121", "H3117", "H3820", "H4428", "H5971", "H8034"}


def reviewed_forms():
    with Path(__file__).with_name("contextual_forms.tsv").open(encoding="utf-8") as f:
        return {
            (row["strong"], row["morph"], row["en"]): (row["fr"], row["es"])
            for row in csv.DictReader(f, delimiter="\t")
        }


REVIEWED_FORMS = reviewed_forms()


def suffixed_preposition(morph, sense):
    suffix = morph.removeprefix("HR/Sp")
    prep, _, pronoun = sense.partition(" ")
    if suffix not in PRONOUNS or prep not in PREPOSITIONS:
        return
    en, fr, es = PRONOUNS[suffix]
    if pronoun != en:
        return
    fr_prep, es_prep = PREPOSITIONS[prep]
    if prep == "with" and suffix in {"1cs", "2ms", "2fs"}:
        es_phrase = "conmigo" if suffix == "1cs" else "contigo"
    else:
        es_phrase = f"{es_prep} {es}"
    return f"{fr_prep} {fr}".replace("de e", "d’e"), es_phrase


def sources(source_dir, template, spans):
    for span in spans.split():
        name = template.format(span)
        url = BASE + "/" + quote("Translators Amalgamated OT+NT/" + name)
        source = (source_dir / name).open("rb") if source_dir else urlopen(url, timeout=90)
        with source as stream:
            for line in stream:
                yield line.decode("utf-8").rstrip("\r\n")


def english(text):
    text = re.sub(r"\{[\d.]+\}|\[([Tt]he|[Aa]n?|[\d.]+)\]", "", text)
    text = re.sub(r"^\s*\(?[\d.]+[ab]?\)? ", "", text)
    visible = re.sub(r"<[^>]+>", "", text)
    if visible.strip(" /"):
        text = visible
    text = text.replace("<obj.>", "direct object marker")
    text = text.translate(str.maketrans("", "", "<>[]¿"))
    possessive = re.fullmatch(r"(.*?/ )?([^/]+)/ (my|your|his|her|its|our|their)", text)
    if possessive:
        text = f"{possessive[1] or ''}{possessive[3]} {possessive[2]}"
    return " ".join(text.replace("/", " ").split()).strip(" .,;:?!—‘’") or None


def step_index(source_dir):
    index = {}
    for line in sources(source_dir, GREEK, "Mat-Jhn Act-Rev"):
        token = parse_tagnt_line(line)
        if token:
            index[token.ref] = english(line.split("\t")[2])
    for line in sources(source_dir, HEBREW, "Gen-Deu Jos-Est Job-Sng Isa-Mal"):
        ref = HEBREW_REF.match(line)
        if ref:
            book, ch, vs, heb_ch, heb_vs, pos = ref.groups()
            _, text, _, gloss, *_ = line.split("\t")
            key = book.upper(), int(heb_ch or ch), int(heb_vs or vs), int(pos)
            index[key, CONSONANTS.sub("", text)] = english(gloss)
    return index


def verses(book):
    if book.get("tagnt"):
        path = DATA / "greek/preview/greek-sblgnt" / REVISION / f"{book['id']}.json"
        for chapter in json.loads(path.read_bytes())["chapters"].values():
            yield from {v["verse"]: v for v in chapter if v["verse"] is not None}.values()
    else:
        for path in sorted((DATA / "oe" / book["oe"]).glob("*.json")):
            yield from json.loads(path.read_bytes())


def translate(word, en, entries):
    strong = word["strong"].split("/")[-1]
    morph = word["morph"]
    sense = en.lower()
    if pair := REVIEWED_FORMS.get((word["strong"], morph, sense)):
        return pair
    if morph.startswith("HR/Sp"):
        return suffixed_preposition(morph, sense)
    if strong == "G3588" and morph.startswith("T-") and sense in ARTICLES:
        case, number, gender = morph[2:5]
        if (sense == "of the" and case != "G") or (sense == "to the" and case != "D"):
            return
        forms = ARTICLES[sense]
        masculine, feminine = forms[2:] if number == "P" else forms[:2]
        return feminine if gender == "F" else masculine
    if strong == "G1510":
        sense = re.sub(r"^(i|you|he|she|it|we|they) ", "", sense)
    if (strong, morph, sense) in VERBS:
        return VERBS[strong, morph, sense]
    if (strong, sense) in SENSES:
        return SENSES[strong, sense]
    if sense.startswith("and ") and word["strong"].startswith("Hc/"):
        root = {
            "strong": word["strong"].removeprefix("Hc/"),
            "morph": "H" + morph.partition("/")[2],
        }
        pair = translate(root, sense.removeprefix("and "), entries)
        if pair:
            conjunction = "e " if re.match(r"^h?i(?![aeiou])", pair[1], re.I) else "y "
            return "et " + pair[0], conjunction + pair[1]
    strong = re.sub(r"^(G[0-9]{4})[A-Z]$", r"\1", strong)
    gloss = entries.get(strong, {}).get("gloss", {})
    if not all(gloss.get(lang) for lang in ("en", "fr", "es")):
        return
    fr, es = gloss["fr"], gloss["es"]
    if re.search(r"[,;/()]", fr + es):
        return
    lemma = gloss["en"].lower()
    if strong in {"H3068", "H3069"} and lemma == "yhwh":
        if sense == "yahweh" and morph == "HNp":
            return fr, es
        if sense == "to yahweh" and morph == "HR/Np":
            return "à " + fr, "a " + es
    if morph.startswith("HN") and strong in FEMININE | MASCULINE:
        owner = POSSESSIVES.get(morph.partition("/Sp")[2])
        if owner and sense == owner[0] + " " + lemma:
            _, masculine, feminine, determiner = owner
            if strong in FEMININE:
                if determiner.endswith("o"):
                    determiner = determiner[:-1] + "a"
                return feminine + " " + fr, determiner + " " + es
            return masculine + " " + fr, determiner + " " + es
    if morph.startswith("N-GS") and sense == "of " + lemma:
        if strong in {"G2962", "G3772"}:
            return "du " + fr, "del " + es
        prefix = "d’" if re.match(r"[aeioué]", fr, re.I) else "de "
        return prefix + fr, "de " + es
    if morph.startswith("N-DS") and sense == "to " + lemma:
        return "à " + fr, "a " + es
    if sense == lemma and (morph.startswith(("N-", "HN", "HTo")) or morph == "CONJ"):
        return fr, es
    if morph.endswith(("sc", "pc")) and sense == lemma + " of":
        return fr + " de", es + " de"
    if morph.startswith("HTd/N") and sense == "the " + lemma:
        if strong in {"H4428", "H5971", "H3117", "H3548"}:
            return "le " + fr, "el " + es
        if strong in {"H1004", "H216", "H3027"}:
            return "la " + fr, "la " + es


def build_book(book, index, entries, counts):
    result = {}
    for verse in verses(book):
        ch, vs = verse["chapter"], verse["verse"]
        row = []
        for pos, word in enumerate(verse["words"], start=1):
            counts["total"] += 1
            if book.get("tagnt"):
                en = index.get(word["ref"])
            else:
                key = book["usfx"], ch, vs, pos
                en = index.get((key, CONSONANTS.sub("", word["text"])))
            if not en:
                row.append(None)
                continue
            ref = book["id"], ch, vs, pos
            form = word["strong"], word["morph"], en.lower()
            pair = REVIEWED_FR_ES.get(ref) or translate(word, en, entries)
            en = REVIEWED_EN.get(ref, en)
            counts["reviewed_en" if ref in REVIEWED_EN else "step"] += 1
            if pair:
                reviewed = ref in REVIEWED_FR_ES or form in REVIEWED_FORMS
                counts["reviewed_pair" if reviewed else "rules"] += 1
            row.append([en, *pair] if pair else [en])
        if any(row):
            result[f"{ch}:{vs}"] = row
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path)
    index = step_index(parser.parse_args().source_dir)
    entries = json.loads((INTERLINEAR / "entries.json").read_bytes())
    counts = Counter()
    output = INTERLINEAR / "books"
    output.mkdir(exist_ok=True)
    for book in load_books():
        result = build_book(book, index, entries, counts)
        path = output / f"{book['id']}.json"
        path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for source, count in sorted(counts.items()):
        print(f"{source} {count} ({count/counts['total']:.4%})")


if __name__ == "__main__":
    main()
