import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

from scripts.books import load_books
from scripts.dict.contextual_particles import particle_phrase, revise_particles
from scripts.dict.contextual_names import joined_name, name_phrase
from scripts.dict.contextual_verbs import revise_verbs, verb_phrase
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
    ("samuel2", 19, 18, 10): "plus ten",
    ("chronicles1", 25, 22, 7): "ten",
    ("ezekiel", 43, 17, 2): "is fourteen",
    ("ezekiel", 43, 17, 3): "cubits",
    ("ezekiel", 43, 17, 5): "by fourteen",
    ("ezekiel", 43, 17, 6): "cubits",
    ("esther", 3, 12, 6): "on the",
    ("esther", 3, 12, 7): "thirteenth",
    ("genesis", 1, 1, 1): "In the beginning",
    ("genesis", 1, 1, 2): "created",
}
REVIEWED_FR_ES = {
    ("samuel2", 15, 3, 6): ("est bonne", "es bueno"),
    ("samuel2", 15, 3, 7): ("et juste", "y justo"),
    ("judges", 9, 24, 2): ("violence faite aux", "violencia contra los"),
    ("ezekiel", 44, 10, 7): ("quand s’égara", "cuando se extravió"),
    ("deuteronomy", 21, 16, 16): ("de préférence", "con preferencia"),
    ("deuteronomy", 21, 16, 17): ("au", "al"),
    ("genesis", 33, 14, 9): ("au rythme de", "al paso de"),
    ("genesis", 33, 14, 13): ("et au rythme de", "y al paso de"),
    ("amos", 3, 7, 7): ("si", "si"),
    ("amos", 3, 7, 8): ("ce n’est que", "no es que"),
    ("leviticus", 13, 30, 10): ("et il s’y trouve", "y hay en ella"),
    ("genesis", 7, 17, 12): ("et elle s’éleva", "y se elevó"),
    ("job", 32, 21, 6): ("et envers", "y a"),
    ("hosea", 9, 6, 4): ("à cause de la dévastation", "a causa de la devastación"),
    ("samuel2", 14, 25, 14): ("ne… pas", "no"),
    ("samuel2", 14, 25, 15): ("il y avait", "había"),
    ("numbers", 17, 28, 9): ("allons-nous tous périr", "vamos todos a morir"),
    ("psalms", 42, 4, 1): ("ont été", "han sido"),
    ("psalms", 42, 4, 2): ("pour moi", "para mí"),
    ("daniel", 2, 42, 9): ("en", "en"),
    ("daniel", 2, 42, 10): ("partie", "parte"),
    ("daniel", 10, 21, 14): ("si", "si"),
    ("daniel", 10, 21, 15): ("ce n’est", "no es"),
    ("romans", 12, 9, 2): ("amour", "amor"),
    ("romans", 12, 9, 3): ("soit sincère", "sea sincero"),
    ("leviticus", 25, 35, 2): ("il s’appauvrit", "se empobrece"),
    ("jeremiah", 16, 2, 6): ("tu auras", "tendrás"),
    ("jeremiah", 16, 2, 7): ("pour toi", "para ti"),
    ("zechariah", 4, 2, 3): ("que", "qué"),
    ("zechariah", 4, 2, 4): ("toi", "estás"),
    ("zechariah", 4, 2, 5): ("vois", "viendo"),
    ("genesis", 32, 20, 2): ("aussi", "también"),
    ("exodus", 23, 9, 5): ("vous connaissez", "conocéis"),
    ("ezekiel", 5, 17, 5): ("sauvages", "salvajes"),
    ("psalms", 24, 10, 3): ("est-ce", "es este"),
    ("deuteronomy", 9, 6, 4): ("à cause de ta justice", "por tu justicia"),
    ("micah", 5, 7, 20): ("de libérateur", "quien libre"),
    ("samuel2", 12, 5, 4): ("contre l’homme", "contra el hombre"),
    ("matthew", 20, 21, 18): ("à", "a"),
    ("matthew", 20, 21, 19): ("droite", "derecha"),
    ("matthew", 20, 21, 23): ("à", "a"),
    ("matthew", 20, 21, 24): ("gauche", "izquierda"),
    ("psalms", 122, 9, 6): ("le bien", "el bien"),
    ("isaiah", 47, 14, 13): ("sera une braise", "será una brasa"),
    ("genesis", 6, 14, 14): ("avec de la poix", "con brea"),
    ("ecclesiastes", 2, 16, 7): ("pour longtemps", "por mucho tiempo"),
    ("leviticus", 13, 20, 9): ("est devenu", "se volvió"),
    ("chronicles2", 20, 21, 8): ("dans la splendeur de", "en el esplendor de"),
    ("genesis", 2, 9, 18): ("du bien", "del bien"),
    ("genesis", 2, 9, 19): ("et du mal", "y del mal"),
    ("genesis", 2, 17, 3): ("du bien", "del bien"),
    ("psalms", 80, 16, 2): ("que", "que"),
    ("psalms", 80, 16, 3): ("a plantée", "plantó"),
    ("samuel2", 12, 3, 6): ("une agnelle", "una cordera"),
    ("samuel2", 12, 3, 12): ("et elle grandissait", "y crecía"),
    ("samuel2", 12, 3, 18): ("elle mangeait", "comía"),
    ("samuel2", 12, 3, 20): ("elle buvait", "bebía"),
    ("samuel2", 12, 3, 22): ("elle se couchait", "se acostaba"),
    ("jeremiah", 9, 9, 12): ("car il n’y a", "porque no hay"),
    ("jeremiah", 9, 9, 13): ("personne", "nadie"),
    ("jeremiah", 9, 9, 14): ("qui passe", "que pase"),
    ("samuel1", 22, 13, 7): ("contre moi", "contra mí"),
    ("romans", 1, 20, 12): ("le", "el"),
    ("romans", 1, 20, 14): ("éternel", "eterno"),
    ("jonah", 1, 5, 14): ("pour alléger", "para aligerar"),
    ("jonah", 1, 5, 15): ("leur charge", "su carga"),
    ("leviticus", 13, 20, 5): ("est profonde", "es profunda"),
    ("isaiah", 29, 1, 9): ("à", "a"),
    ("chronicles1", 22, 9, 21): ("à", "a"),
    ("job", 42, 3, 5): ("sans", "sin"),
    ("daniel", 5, 2, 18): ("dans ces vases", "en esas vasijas"),
    ("jeremiah", 5, 15, 17): ("dont", "de la que"),
    ("jeremiah", 5, 15, 18): ("tu ne connais pas", "no conoces"),
    ("jeremiah", 5, 15, 19): ("la langue", "la lengua"),
    ("james", 2, 18, 11): ("moi", "me"),
    ("matthew", 7, 2, 2): ("le même", "el mismo"),
    ("matthew", 7, 2, 4): ("jugement", "juicio"),
    ("matthew", 7, 2, 9): ("la même", "la misma"),
    ("ecclesiastes", 4, 16, 2): ("de fin", "fin"),
    ("exodus", 4, 7, 10): ("et il l’a fait sortir", "y la sacó"),
    ("exodus", 4, 7, 13): ("elle était revenue", "había vuelto"),
    ("ezekiel", 42, 5, 5): ("elles occupaient", "ocupaban"),
    ("ezekiel", 42, 5, 6): ("galeries", "galerías"),
    ("acts", 15, 30, 12): ("ils ont remis", "entregaron"),
    ("genesis", 29, 17, 1): ("et les yeux de", "y los ojos de"),
    ("revelation", 11, 14, 3): ("le", "el"),
    ("revelation", 11, 14, 4): ("deuxième", "segundo"),
    ("revelation", 11, 14, 5): ("est passé", "ha pasado"),
    ("revelation", 11, 14, 9): ("le", "el"),
    ("revelation", 11, 14, 10): ("troisième", "tercero"),
    ("psalms", 42, 9, 10): ("au Dieu de", "al Dios de"),
    ("psalms", 78, 60, 6): ("parmi les hommes", "entre los hombres"),
    ("genesis", 47, 17, 17): ("avec de la nourriture", "con comida"),
    ("joshua", 15, 21, 3): ("à l’extrémité", "en el extremo"),
    ("matthew", 27, 4, 6): ("eux", "ellos"),
    ("revelation", 12, 4, 7): ("tiers", "tercio"),
    ("hebrews", 2, 14, 13): ("aux", "de las"),
    ("hebrews", 2, 14, 14): ("mêmes choses", "mismas cosas"),
    ("leviticus", 4, 27, 9): ("un", "uno"),
    ("esther", 1, 12, 14): ("brûlait", "ardía"),
    ("exodus", 30, 13, 9): ("selon le sicle de", "según el siclo de"),
    ("timothy1", 3, 8, 7): ("au vin", "al vino"),
    ("kings2", 3, 25, 4): ("parcelle de terre", "parcela de tierra"),
    ("kings2", 3, 25, 9): ("et ils l’ont remplie", "y la llenaron"),
    ("kings2", 3, 25, 23): ("et ils l’ont entourée", "y la rodearon"),
    ("kings2", 3, 25, 24): ("les frondeurs", "los honderos"),
    ("kings2", 3, 25, 25): ("et ils l’ont frappée", "y la golpearon"),
    ("romans", 3, 24, 1): ("étant justifiés", "siendo justificados"),
    ("romans", 3, 24, 2): ("gratuitement", "gratuitamente"),
    ("romans", 3, 24, 3): ("par", "por"),
    ("romans", 3, 24, 4): ("sa", "su"),
    ("romans", 3, 24, 9): ("qui", "que"),
    ("romans", 3, 24, 10): ("est en", "está en"),
    ("romans", 14, 10, 4): ("juges-tu", "juzgas"),
    ("romans", 14, 10, 12): ("méprises-tu", "menosprecias"),
    ("romans", 14, 10, 18): ("nous comparaîtrons devant", "compareceremos ante"),
    ("john1", 3, 1, 19): ("connaît", "conoce"),
    ("john1", 3, 1, 20): ("nous", "nos"),
    ("luke", 24, 17, 11): ("entre", "entre"),
    ("luke", 24, 17, 12): ("vous", "vosotros"),
    ("luke", 22, 6, 5): ("opportunité", "oportunidad"),
    ("samuel2", 19, 18, 10): ("plus dix", "más diez"),
    ("chronicles1", 25, 22, 7): ("dix", "diez"),
    ("ezekiel", 43, 17, 2): ("mesure quatorze", "mide catorce"),
    ("ezekiel", 43, 17, 3): ("coudées", "codos"),
    ("ezekiel", 43, 17, 5): ("sur quatorze", "por catorce"),
    ("ezekiel", 43, 17, 6): ("coudées", "codos"),
    ("esther", 3, 12, 6): ("le", "el"),
    ("esther", 3, 12, 7): ("treizième", "decimotercer"),
    ("kings1", 6, 1, 21): ("sur", "sobre"),
    ("ezra", 9, 10, 6): ("cela", "esto"),
    ("matthew", 14, 19, 23): ("ayant rompu", "habiendo partido"),
    ("revelation", 21, 23, 14): ("en elle", "en ella"),
    ("job", 16, 15, 3): ("sur", "sobre"),
    ("psalms", 20, 6, 3): ("et au nom de", "y en nombre de"),
    ("judges", 6, 39, 3): ("à", "a"),
    ("jeremiah", 3, 6, 8): ("ce que", "lo que"),
    ("genesis", 2, 17, 4): ("et le mal", "y el mal"),
    ("chronicles2", 13, 19, 3): ("à la poursuite de", "en pos de"),
    ("genesis", 11, 4, 14): ("sur", "sobre"),
    ("psalms", 56, 6, 6): ("tous", "todos"),
    ("mark", 14, 49, 3): ("j’étais", "estaba"),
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
    ("genesis", 1, 10, 1): ("et il appela", "y llamó"),
    ("genesis", 1, 10, 3): ("le sol sec", "a lo seco"),
    ("genesis", 1, 10, 5): ("et l’ensemble des", "y al conjunto de"),
    ("genesis", 1, 10, 6): ("eaux", "las aguas"),
    ("genesis", 1, 10, 7): ("il appela", "llamó"),
    ("genesis", 1, 10, 12): ("c’était bon", "era bueno"),
    ("genesis", 2, 1, 1): ("ainsi furent achevés", "así quedaron terminados"),
    ("genesis", 2, 1, 4): ("et toute", "y todo"),
    ("genesis", 2, 1, 5): ("leur armée", "su ejército"),
    ("john", 1, 10, 4): ("il était", "estaba"),
    ("john", 1, 10, 10): ("vint à l’existence", "llegó a existir"),
    ("john", 1, 10, 14): ("le", "lo"),
    ("john", 1, 10, 16): ("reconnut", "reconoció"),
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
    "of": ("de", "de"),
    "among": ("parmi", "entre"),
    "between": ("entre", "entre"),
    "by": ("par", "por"),
    "after": ("après", "después de"),
    "over": ("sur", "sobre"),
    "before": ("devant", "ante"),
    "around": ("autour de", "alrededor de"),
    "behind": ("derrière", "detrás de"),
    "under": ("sous", "debajo de"),
    "toward": ("vers", "hacia"),
    "without": ("sans", "sin"),
    "in place of": ("à la place de", "en lugar de"),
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
    prep, _, pronoun = sense.rpartition(" ")
    if suffix not in PRONOUNS:
        return
    en, fr, es = PRONOUNS[suffix]
    if prep in {"belongs to", "belonged to", "belong to"} and (pronoun == en or (pronoun == "it" and suffix in {"3ms", "3fs"})):
        tense = "appartient" if prep == "belongs to" else "appartenait"
        verb = "pertenece" if prep == "belongs to" else "pertenecía"
        indirect = {
            "moi": ("m’", "me"), "toi": ("t’", "te"),
            "lui": ("lui ", "le"), "elle": ("lui ", "le"),
            "nous": ("nous ", "nos"), "vous": ("vous ", "os"),
            "eux": ("leur ", "les"), "elles": ("leur ", "les"),
        }
        if prep == "belong to":
            tense, verb = "appartiennent", "pertenecen"
        clitic_fr, clitic_es = indirect[fr]
        return clitic_fr + tense, f"{clitic_es} {verb}"
    if pronoun != en or prep not in PREPOSITIONS:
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
            index[key, CONSONANTS.sub("", text)] = english(gloss), ref[0].endswith("=Q")
    return index


def verses(book):
    if book.get("tagnt"):
        path = DATA / "greek/preview/greek-sblgnt" / REVISION / f"{book['id']}.json"
        for chapter in json.loads(path.read_bytes())["chapters"].values():
            yield from {v["verse"]: v for v in chapter if v["verse"] is not None}.values()
    else:
        for path in sorted((DATA / "oe" / book["oe"]).glob("*.json")):
            yield from json.loads(path.read_bytes())


CARDINALS = {
    "two": ("deux", "dos"),
    "three": ("trois", "tres"),
    "four": ("quatre", "cuatro"),
    "five": ("cinq", "cinco"),
    "six": ("six", "seis"),
    "seven": ("sept", "siete"),
    "eight": ("huit", "ocho"),
    "nine": ("neuf", "nueve"),
    "ten": ("dix", "diez"),
    "twelve": ("douze", "doce"),
    "twenty": ("vingt", "veinte"),
    "thirty": ("trente", "treinta"),
    "forty": ("quarante", "cuarenta"),
    "fifty": ("cinquante", "cincuenta"),
    "sixty": ("soixante", "sesenta"),
    "seventy": ("soixante-dix", "setenta"),
    "eighty": ("quatre-vingts", "ochenta"),
    "ninety": ("quatre-vingt-dix", "noventa"),
    "a hundred": ("cent", "cien"),
    "a thousand": ("mille", "mil"),
    "two thousand": ("deux mille", "dos mil"),
    "three thousand": ("trois mille", "tres mil"),
    "four thousand": ("quatre mille", "cuatro mil"),
    "five thousand": ("cinq mille", "cinco mil"),
    "ten thousand": ("dix mille", "diez mil"),
    "eleven": ("onze", "once"),
    "thirteen": ("treize", "trece"),
    "fourteen": ("quatorze", "catorce"),
    "fifteen": ("quinze", "quince"),
    "sixteen": ("seize", "dieciséis"),
    "seventeen": ("dix-sept", "diecisiete"),
    "eighteen": ("dix-huit", "dieciocho"),
    "nineteen": ("dix-neuf", "diecinueve"),
    "thousand": ("mille", "mil"),
}
ADJECTIVES = {
    "secure": (("assuré", "seguro"), ("assurée", "segura")),
    "straightforward": (("franc", "franco"), ("franche", "franca")),
    "willing": (("disposé", "dispuesto"), ("disposée", "dispuesta")),
    "green": (("vert", "verde"), ("verte", "verde")),
    "worthless": (("méprisable", "despreciable"), ("méprisable", "despreciable")),
    "miserable": (("misérable", "miserable"), ("misérable", "miserable")),
    "cunning": (("rusé", "astuto"), ("rusée", "astuta")),
    "greedy": (("avide", "codicioso"), ("avide", "codiciosa")),
    "proud": (("orgueilleux", "orgulloso"), ("orgueilleuse", "orgullosa")),
    "brave": (("courageux", "valiente"), ("courageuse", "valiente")),
    "sweet": (("doux", "dulce"), ("douce", "dulce")),
    "smooth": (("lisse", "liso"), ("lisse", "lisa")),
    "fresh": (("frais", "fresco"), ("fraîche", "fresca")),
    "genuine": (("authentique", "genuino"), ("authentique", "genuina")),
    "difficult": (("difficile", "difícil"), ("difficile", "difícil")),
    "precise": (("précis", "preciso"), ("précise", "precisa")),
    "fruitless": (("stérile", "estéril"), ("stérile", "estéril")),
    "useless": (("inutile", "inútil"), ("inutile", "inútil")),
    "corrupt": (("corrompu", "corrupto"), ("corrompue", "corrupta")),
    "visible": (("visible", "visible"), ("visible", "visible")),
    "invisible": (("invisible", "invisible"), ("invisible", "invisible")),
    "peaceful": (("paisible", "pacífico"), ("paisible", "pacífica")),
    "mortal": (("mortel", "mortal"), ("mortelle", "mortal")),
    "immortal": (("immortel", "inmortal"), ("immortelle", "inmortal")),
    "disobedient": (("désobéissant", "desobediente"), ("désobéissante", "desobediente")),
    "obedient": (("obéissant", "obediente"), ("obéissante", "obediente")),
    "thankful": (("reconnaissant", "agradecido"), ("reconnaissante", "agradecida")),
    "jealous": (("jaloux", "celoso"), ("jalouse", "celosa")),
    "patient": (("patient", "paciente"), ("patiente", "paciente")),
    "compassionate": (("compatissant", "compasivo"), ("compatissante", "compasiva")),
    "narrow": (("étroit", "estrecho"), ("étroite", "estrecha")),
    "left": (("gauche", "izquierdo"), ("gauche", "izquierda")),
    "paralytic": (("paralytique", "paralítico"), ("paralytique", "paralítica")),
    "crippled": (("estropié", "lisiado"), ("estropiée", "lisiada")),
    "manifest": (("manifeste", "manifiesto"), ("manifeste", "manifiesta")),
    "approved": (("approuvé", "aprobado"), ("approuvée", "aprobada")),
    "devout": (("pieux", "piadoso"), ("pieuse", "piadosa")),
    "earthly": (("terrestre", "terrenal"), ("terrestre", "terrenal")),
    "sinful": (("pécheur", "pecador"), ("pécheresse", "pecadora")),
    "private": (("privé", "privado"), ("privée", "privada")),
    "acceptable": (("acceptable", "aceptable"), ("acceptable", "aceptable")),
    "secret": (("secret", "secreto"), ("secrète", "secreta")),
    "elect": (("élu", "elegido"), ("élue", "elegida")),
    "unbelieving": (("incrédule", "incrédulo"), ("incrédule", "incrédula")),
    "blameless": (("irréprochable", "intachable"), ("irréprochable", "intachable")),
    "golden": (("doré", "dorado"), ("dorée", "dorada")),
    "arrogant": (("arrogant", "arrogante"), ("arrogante", "arrogante")),
    "slain": (("tué", "muerto"), ("tuée", "muerta")),
    "joyful": (("joyeux", "alegre"), ("joyeuse", "alegre")),
    "hard": (("dur", "duro"), ("dure", "dura")),
    "fortified": (("fortifié", "fortificado"), ("fortifiée", "fortificada")),
    "former": (("précédent", "anterior"), ("précédente", "anterior")),
    "lower": (("inférieur", "inferior"), ("inférieure", "inferior")),
    "upper": (("supérieur", "superior"), ("supérieure", "superior")),
    "outer": (("extérieur", "exterior"), ("extérieure", "exterior")),
    "inner": (("intérieur", "interior"), ("intérieure", "interior")),
    "better": (("meilleur", "mejor"), ("meilleure", "mejor")),
    "greater": (("plus grand", "mayor"), ("plus grande", "mayor")),
    "stronger": (("plus fort", "más fuerte"), ("plus forte", "más fuerte")),
    "fruitful": (("fécond", "fecundo"), ("féconde", "fecunda")),
    "faithless": (("infidèle", "infiel"), ("infidèle", "infiel")),
    "desolate": (("dévasté", "desolado"), ("dévastée", "desolada")),
    "violent": (("violent", "violento"), ("violente", "violenta")),
    "profane": (("profane", "profano"), ("profane", "profana")),
    "unfaithful": (("infidèle", "infiel"), ("infidèle", "infiel")),
    "unrighteous": (("injuste", "injusto"), ("injuste", "injusta")),
    "unjust": (("injuste", "injusto"), ("injuste", "injusta")),
    "just": (("juste", "justo"), ("juste", "justa")),
    "fearful": (("craintif", "temeroso"), ("craintive", "temerosa")),
    "distant": (("lointain", "lejano"), ("lointaine", "lejana")),
    "near": (("proche", "cercano"), ("proche", "cercana")),
    "dry": (("sec", "seco"), ("sèche", "seca")),
    "broad": (("large", "ancho"), ("large", "ancha")),
    "crooked": (("tortueux", "torcido"), ("tortueuse", "torcida")),
    "straight": (("droit", "recto"), ("droite", "recta")),
    "sharp": (("tranchant", "afilado"), ("tranchante", "afilada")),
    "hungry": (("affamé", "hambriento"), ("affamée", "hambrienta")),
    "silent": (("silencieux", "silencioso"), ("silencieuse", "silenciosa")),
    "merciful": (("miséricordieux", "misericordioso"), ("miséricordieuse", "misericordiosa")),
    "gentle": (("doux", "manso"), ("douce", "mansa")),
    "angry": (("irrité", "enojado"), ("irritée", "enojada")),
    "deep": (("profond", "profundo"), ("profonde", "profunda")),
    "dark": (("sombre", "oscuro"), ("sombre", "oscura")),
    "heavy": (("lourd", "pesado"), ("lourde", "pesada")),
    "sure": (("certain", "seguro"), ("certaine", "segura")),
    "afraid": (("effrayé", "asustado"), ("effrayée", "asustada")),
    "foreign": (("étranger", "extranjero"), ("étrangère", "extranjera")),
    "uncertain": (("incertain", "incierto"), ("incertaine", "incierta")),
    "many": (("nombreux", "mucho"), ("nombreuses", "mucha")),
    "numerous": (("nombreux", "numeroso"), ("nombreuses", "numerosa")),
    "upright": (("intègre", "recto"), ("intègre", "recta")),
    "barren": (("stérile", "estéril"), ("stérile", "estéril")),
    "lame": (("boiteux", "cojo"), ("boiteuse", "coja")),
    "deaf": (("sourd", "sordo"), ("sourde", "sorda")),
    "mute": (("muet", "mudo"), ("muette", "muda")),
    "uncircumcised": (("incirconcis", "incircunciso"), ("incirconcise", "incircuncisa")),
    "sick": (("malade", "enfermo"), ("malade", "enferma")),
    "guilty": (("coupable", "culpable"), ("coupable", "culpable")),
    "perfect": (("parfait", "perfecto"), ("parfaite", "perfecta")),
    "false": (("faux", "falso"), ("fausse", "falsa")),
    "weak": (("faible", "débil"), ("faible", "débil")),
    "cold": (("froid", "frío"), ("froide", "fría")),
    "black": (("noir", "negro"), ("noire", "negra")),
    "red": (("rouge", "rojo"), ("rouge", "roja")),
    "long": (("long", "largo"), ("longue", "larga")),
    "hidden": (("caché", "oculto"), ("cachée", "oculta")),
    "needy": (("indigent", "necesitado"), ("indigente", "necesitada")),
    "blessed": (("béni", "bendito"), ("bénie", "bendita")),
    "known": (("connu", "conocido"), ("connue", "conocida")),
    "possible": (("possible", "posible"), ("possible", "posible")),
    "bad": (("mauvais", "malo"), ("mauvaise", "mala")),
    "large": (("grand", "grande"), ("grande", "grande")),
    "humble": (("humble", "humilde"), ("humble", "humilde")),
    "ready": (("prêt", "listo"), ("prête", "lista")),
    "strange": (("étrange", "extraño"), ("étrange", "extraña")),
    "whole": (("entier", "entero"), ("entière", "entera")),
    "afflicted": (("affligé", "afligido"), ("affligée", "afligida")),
    "alive": (("vivant", "vivo"), ("vivante", "viva")),
    "bitter": (("amer", "amargo"), ("amère", "amarga")),
    "foolish": (("insensé", "necio"), ("insensée", "necia")),
    "heavenly": (("céleste", "celestial"), ("céleste", "celestial")),
    "naked": (("nu", "desnudo"), ("nue", "desnuda")),
    "spiritual": (("spirituel", "espiritual"), ("spirituelle", "espiritual")),
    "precious": (("précieux", "precioso"), ("précieuse", "preciosa")),
    "complete": (("complet", "completo"), ("complète", "completa")),
    "innocent": (("innocent", "inocente"), ("innocente", "inocente")),
    "free": (("libre", "libre"), ("libre", "libre")),
    "alone": (("seul", "solo"), ("seule", "sola")),
    "worthy": (("digne", "digno"), ("digne", "digna")),
    "white": (("blanc", "blanco"), ("blanche", "blanca")),
    "blind": (("aveugle", "ciego"), ("aveugle", "ciega")),
    "tenth": (("dixième", "décimo"), ("dixième", "décima")),
    "ninth": (("neuvième", "noveno"), ("neuvième", "novena")),
    "eighth": (("huitième", "octavo"), ("huitième", "octava")),
    "seventh": (("septième", "séptimo"), ("septième", "séptima")),
    "sixth": (("sixième", "sexto"), ("sixième", "sexta")),
    "fifth": (("cinquième", "quinto"), ("cinquième", "quinta")),
    "fourth": (("quatrième", "cuarto"), ("quatrième", "cuarta")),
    "great": (("grand", "grande"), ("grande", "grande")),
    "good": (("bon", "bueno"), ("bonne", "buena")),
    "holy": (("saint", "santo"), ("sainte", "santa")),
    "first": (("premier", "primero"), ("première", "primera")),
    "second": (("deuxième", "segundo"), ("deuxième", "segunda")),
    "third": (("troisième", "tercero"), ("troisième", "tercera")),
    "other": (("autre", "otro"), ("autre", "otra")),
    "new": (("nouveau", "nuevo"), ("nouvelle", "nueva")),
    "beloved": (("bien-aimé", "amado"), ("bien-aimée", "amada")),
    "evil": (("mauvais", "malo"), ("mauvaise", "mala")),
    "righteous": (("juste", "justo"), ("juste", "justa")),
    "another": (("autre", "otro"), ("autre", "otra")),
    "living": (("vivant", "vivo"), ("vivante", "viva")),
    "pure": (("pur", "puro"), ("pure", "pura")),
    "unclean": (("impur", "impuro"), ("impure", "impura")),
    "wicked": (("méchant", "malvado"), ("méchante", "malvada")),
    "full": (("plein", "lleno"), ("pleine", "llena")),
    "mighty": (("puissant", "poderoso"), ("puissante", "poderosa")),
    "wise": (("sage", "sabio"), ("sage", "sabia")),
    "small": (("petit", "pequeño"), ("petite", "pequeña")),
    "own": (("propre", "propio"), ("propre", "propia")),
    "right": (("droit", "derecho"), ("droite", "derecha")),
    "poor": (("pauvre", "pobre"), ("pauvre", "pobre")),
    "rich": (("riche", "rico"), ("riche", "rica")),
    "strong": (("fort", "fuerte"), ("forte", "fuerte")),
    "beautiful": (("beau", "hermoso"), ("belle", "hermosa")),
    "faithful": (("fidèle", "fiel"), ("fidèle", "fiel")),
    "true": (("vrai", "verdadero"), ("vraie", "verdadera")),
    "eternal": (("éternel", "eterno"), ("éternelle", "eterna")),
    "last": (("dernier", "último"), ("dernière", "última")),
    "old": (("vieux", "viejo"), ("vieille", "vieja")),
    "young": (("jeune", "joven"), ("jeune", "joven")),
    "high": (("haut", "alto"), ("haute", "alta")),
    "empty": (("vide", "vacío"), ("vide", "vacía")),
    "clean": (("pur", "limpio"), ("pure", "limpia")),
    "dead": (("mort", "muerto"), ("morte", "muerta")),
}


def adjective(morph, sense):
    if sense in CARDINALS and morph.startswith(("HAc", "HTd/Ac", "A-")):
        return CARDINALS[sense]
    if sense not in ADJECTIVES:
        return
    if re.fullmatch(r"A-.[SP][MFN](?:-C)?", morph):
        plural, feminine = morph[3] == "P", morph[4] == "F"
    elif match := re.fullmatch(r"H(?:Td/)?A[ao]([mf])([sp])[ac]", morph):
        plural, feminine = match[2] == "p", match[1] == "f"
    else:
        return
    if sense in {"many", "numerous"} and not plural:
        return
    return adjective_form(sense, plural, feminine)


def adjective_form(sense, plural, feminine):
    fr, es = ADJECTIVES[sense][feminine]
    if plural:
        if not fr.endswith(("x", "s")):
            fr += "x" if fr.endswith("eau") else "s"
        es = "jóvenes" if es == "joven" else es + ("es" if es.endswith(("l", "r")) else "s")
        return fr, es
    return fr, es


def quantifier(strong, morph, sense):
    greek = re.fullmatch(r"[AX]-([NGDAV])([SP])([MFN])", morph)
    if greek:
        case, number, gender = greek.groups()
        plural, feminine = number == "P", gender == "F"
        if strong == "G3956":
            if sense == "all things are" and gender == "N" and plural:
                return "toutes choses sont", "todas las cosas son"
            if plural and sense in {"all", "of all", "to all", "in all", "than all"}:
                prefix = {
                    "all": ("", ""), "of all": ("de ", "de "), "to all": ("à ", "a "),
                    "in all": ("en ", "en "), "than all": ("que ", "que "),
                }[sense]
                return prefix[0] + ("toutes" if feminine else "tous"), prefix[1] + ("todas" if feminine else "todos")
        if strong == "G0243" and plural and sense == "others":
            return "autres", "otras" if feminine else "otros"
        if strong == "G5100":
            if plural and sense in {"some", "certain"}:
                return ("certaines", "algunas") if feminine else ("certains", "algunos")
            if not plural and sense in {"certain", "a certain"}:
                return ("une certaine", "cierta") if feminine else ("un certain", "cierto")
            if sense == "any" and not plural:
                return "n’importe laquelle" if feminine else "n’importe lequel", "cualquiera"
        if strong in {"G1520", "G5100"} and not plural and sense in {"one", "to one", "of one"}:
            fr, es = ("une", "una") if feminine else ("un", "uno")
            if sense == "to one" and case == "D":
                return "à " + fr, "a " + es
            if sense == "of one" and case == "G":
                return "d’" + fr, "de " + es
            if sense == "one":
                return fr, es
        if strong == "G1538" and not plural and sense == "each":
            return ("chacune", "cada una") if feminine else ("chacun", "cada uno")
    if strong.split("/")[-1] == "H3605" and morph.endswith("Ncmsc"):
        prefix, _, root = sense.rpartition(" ")
        if root in {"all", "every"} and prefix in NOUN_PREPOSITIONS:
            fr, es = NOUN_PREPOSITIONS[prefix]
            if root == "every":
                return fr + " chaque", es + " cada"
            return fr + " tout", es + " todo"
    if strong == "H3605" and sense == "all of you":
        return {"HNcmsc/Sp2mp": ("vous tous", "todos vosotros"),
                "HNcmsc/Sp2fp": ("vous toutes", "todas vosotras")}.get(morph)


def determined_adjective(morph, sense):
    article, _, root = sense.partition(" ")
    if article not in {"the", "a", "an"}:
        return
    if not (form := adjective(morph, root)):
        return
    fr, es = form
    if re.fullmatch(r"H(?:Td/)?A[ao][mf][sp][ac]", morph):
        feminine, plural = morph[-3] == "f", morph[-2] == "p"
    elif re.fullmatch(r"A-.[SP][MFN]", morph):
        feminine, plural = morph[-1] == "F", morph[-2] == "P"
    else:
        return
    if article == "the":
        det_fr, det_es = ARTICLES["the"][2 * plural + feminine]
        if not plural and ELISION.match(fr):
            return "l’" + fr, f"{det_es} {es}"
    elif not plural:
        det_fr, det_es = ("une", "una") if feminine else ("un", "un")
    else:
        return
    return f"{det_fr} {fr}", f"{det_es} {es}"


def adjective_phrase(morph, sense):
    prefix, _, root = sense.partition(" ")
    if sense.startswith("will be ") and morph.startswith("HAc") and sense[8:] in CARDINALS:
        fr, es = CARDINALS[sense[8:]]
        return "seront " + fr, "serán " + es
    if prefix not in {"is", "are", "was", "were"}:
        return
    if root in CARDINALS and morph.startswith("HAc"):
        fr, es = CARDINALS[root]
    elif root in ADJECTIVES and (pair := adjective(morph, root)):
        fr, es = pair
    else:
        return
    temporary = root in {"ready", "sick", "dead", "alive", "empty", "naked", "angry", "afraid", "hidden"}
    verb_fr, verb_es = {
        "is": ("est", "está" if temporary else "es"),
        "are": ("sont", "están" if temporary else "son"),
        "was": ("était", "estaba" if temporary else "era"),
        "were": ("étaient", "estaban" if temporary else "eran"),
    }[prefix]
    if root == "near":
        es = "cerca"
        verb_es = {"is": "está", "are": "están", "was": "estaba", "were": "estaban"}[prefix]
    return f"{verb_fr} {fr}", f"{verb_es} {es}"


def noun_forms():
    with Path(__file__).with_name("contextual_nouns.tsv").open(encoding="utf-8") as f:
        return {
            (strong, row["number"], row["en"]): (row["gender"], row["fr"], row["es"])
            for row in csv.DictReader(f, delimiter="\t")
            for strong in row["strong"].split()
        }


NOUNS = noun_forms()
NOUN_GENDERS = {(fr.lower(), es.lower()): gender for gender, fr, es in NOUNS.values()}
STRESSED_A = {"asta", "ágata", "ave", "ancla", "asna", "hambre", "agua", "arca", "arpa", "alma", "águila", "área", "arma", "ala", "hacha"}
ELISION = re.compile(r"[aeiouéèêâîôœ]|homme|heure|honneur|huile|hérit|holocauste|humanité|hospitalité|habileté|herbe|hostilité|humain|humanité|humili|humilité|hypocri|hébreu|helléniste|hiver|hameçon|horreur|hysope", re.I)
NOUN_PREPOSITIONS = {
    **PREPOSITIONS, "in": ("dans", "en"), "like": ("comme", "como"), "as": ("comme", "como"),
    "according to": ("selon", "según"), "more than": ("plus que", "más que"),
    "at": ("à", "en"), "into": ("dans", "en"), "out of": ("hors de", "fuera de"),
    "through": ("à travers", "a través de"), "about": ("au sujet de", "acerca de"),
}
NOUN_PHRASE = re.compile(
    r"(?:(of|to|from|in|with|for|like|as|on|against|over|by|before|under|among|toward|at|according to|more than|into|through|about|out of) )?"
    r"(?:(the|a|an|my|your|his|her|our|their|its) )?([a-z]+(?: [a-z]+)*?)( of)?"
)


def possessive(owner, gender, fr, plural):
    vowel = ELISION.match(fr)
    _, masculine, feminine, det = owner
    if plural:
        det_fr = {
            "mon": "mes", "ton": "tes", "son": "ses",
            "notre": "nos", "votre": "vos", "leur": "leurs",
        }[masculine]
    else:
        det_fr = masculine if vowel or gender[0] == "m" else feminine
    if gender[1] == "f" and det.endswith("o"):
        det = det[:-1] + "a"
    return det_fr, det + ("s" if plural else "")


def greek_possessives(words, row):
    owners = {
        "P-1GS": "1cs", "P-2GS": "2ms", "P-1GP": "1cp", "P-2GP": "2mp",
        "P-GSM": "3ms", "P-GSF": "3fs", "P-GPM": "3mp", "P-GPF": "3fp",
    }
    for i, gloss in enumerate(row[:-1]):
        if not gloss or len(gloss) != 1:
            continue
        morph = words[i]["morph"]
        if match := re.fullmatch(r"S-([12])([SP])[NGAD][SP][MFN]", morph):
            morph = f"P-{match[1]}G{match[2]}"
        owner = POSSESSIVES.get(owners.get(morph))
        if morph == "P-GSF" and i and words[i - 1]["morph"] == "PREP" and gloss[0].lower() == "her":
            gloss.extend(("elle", "ella"))
            continue
        if not owner or owner[0] != gloss[0].lower():
            continue
        j = i + 1
        if words[j]["morph"].startswith("T-") and j + 1 < len(row):
            j += 1
        noun = row[j]
        if not words[j]["morph"].startswith("N-") or not noun or len(noun) != 3:
            continue
        gender = NOUN_GENDERS.get((noun[1].lower(), noun[2].lower()))
        if gender:
            gloss.extend(possessive(owner, gender, noun[1], words[j]["morph"][3] == "P"))


FRENCH_EN_NOUNS = {"tongues", "god", "flesh", "prayer", "truth", "word", "spirit"}


def noun_phrase(strong, morph, sense):
    greek = re.fullmatch(r"N-([NGDAV])([SP])[MFN].*", morph)
    hebrew = re.fullmatch(r"[HA](Rd?/|R/Td/|Td/)?N[cg].([spd])([ac])(?:/Sp(...))?", morph)
    phrase = NOUN_PHRASE.fullmatch(sense)
    if not phrase or not (greek or hebrew):
        return
    prep, article, noun, construct = phrase.groups()
    if greek:
        cases = {"of": "G", "to": "D", "for": "D", "in": "D", "with": "D", "by": "D"}
        if construct or (prep in cases and cases[prep] != greek[1]):
            return
        plural = greek[2] == "P"
        owner = None
    else:
        if bool(prep) != (hebrew[1] in {"R/", "Rd/", "R/Td/"}):
            return
        if construct and hebrew[3] != "c":
            return
        plural = hebrew[2] != "s"
        owner = POSSESSIVES.get(hebrew[4])
        if article == "its" and hebrew[4] in {"3ms", "3fs"}:
            article = owner[0]
        if hebrew[4] and (not owner or article != owner[0]):
            return
    if hebrew and noun in {"god", "face", "water", "wood", "life", "strength", "heaven"}:
        plural = False
    if strong == "H6629" and noun == "sheep":
        plural = True
    form = NOUNS.get((strong, "p" if plural else "s", noun))
    if hebrew and not form:
        plural = not plural
        form = NOUNS.get((strong, "p" if plural else "s", noun))
    if not form:
        return
    gender, fr, es = form
    vowel = ELISION.match(fr)
    if not article and (construct or not fr[0].isupper()):
        if prep == "more than" or morph.startswith("HRd/"):
            article = "the"
        elif construct and prep in {"in", "for", "by", "like", "at", "according to", "into", "to", "from"}:
            article = "the"
        elif greek:
            if prep in {"for", "through", "about", "out of"}:
                article = "the"
            if prep == "in" and noun not in FRENCH_EN_NOUNS:
                article = "the"
            if prep == "by" and not plural and noun not in {"nature", "day"}:
                article = "the"
    if owner:
        det_fr, det = possessive(owner, gender, fr, plural)
        fr = det_fr + " " + fr
        es = det + " " + es
    elif article == "the":
        fr = ("les " if plural else "l’" if vowel else "la " if gender[0] == "f" else "le ") + fr
        feminine = gender[1] == "f" and es.split()[0] not in STRESSED_A
        es = ARTICLES["the"][2 * plural + feminine][1] + " " + es
    elif article in {"a", "an"} and not plural:
        fr = ("une " if gender[0] == "f" else "un ") + fr
        es = ("una " if gender[1] == "f" and es.split()[0] not in STRESSED_A else "un ") + es
    elif article:
        return
    if prep:
        pf, pe = NOUN_PREPOSITIONS[prep]
        if greek and not article:
            if prep == "in" and noun in FRENCH_EN_NOUNS:
                pf = "en"
            if prep in {"with", "by"} and plural:
                pf += " des"
            if prep == "by" and noun == "nature":
                return "par nature", "por naturaleza"
            if prep == "by" and noun == "day":
                return "de jour", "de día"
        if prep == "into" and noun not in {"tent", "city", "house", "pit", "river", "sea", "field", "prison", "land"}:
            pf = "en"
        fr = pf + " " + fr
        es = pe + " " + es
        if fr.startswith(("plus que un ", "plus que une ")):
            fr = "plus qu’" + fr[9:]
        for start, replacement in (("de le ", "du "), ("de les ", "des "), ("à le ", "au "), ("à les ", "aux ")):
            if fr.startswith(start):
                fr = replacement + fr[len(start):]
        if fr.startswith(("de un ", "de une ")):
            fr = "d’" + fr[3:]
        elif pf == "de" and not article and vowel:
            fr = "d’" + fr[3:]
        fr = re.sub(r" de les ", " des ", fr)
        fr = re.sub(r" de le ", " du ", fr)
        es = re.sub(r"\bde el ", "del ", es)
        es = re.sub(r"^a el ", "al ", es)
    if construct:
        return fr + " de", es + " de"
    return fr, es


def substantive(strong, morph, sense):
    if sense.split(" ")[-1] in {"good", "evil"} and sense not in {"for good", "from evil", "for evil", "to evil"}:
        return
    if match := re.fullmatch(r"H(Td/|Rd?/)?A[aco]([mfb])([spd])([ac])", morph):
        prep, gender, number, state = match.groups()
        return noun_phrase(strong, f"H{prep or ''}Nc{gender}{number}{state}", sense)
    if re.fullmatch(r"A-.[SP][MFN]", morph):
        return noun_phrase(strong, "N" + morph[1:], sense)


def nominal_clause(strong, morph, sense):
    if not re.match(r"[HA](?:Rd?/|Td/)?N[cg]", morph):
        return
    if morph.endswith("/Sd") and sense.endswith(" towards"):
        root = sense[:-8].removeprefix("the ")
        return noun_phrase(strong, "HR/" + morph[1:-3].removeprefix("Td/"), "toward the " + root)
    if morph.startswith("A") and morph.endswith("d/Td") and sense.endswith(" the"):
        root = sense[:-4]
        if morph.startswith("AR/"):
            prep, _, root = root.partition(" ")
            return noun_phrase(strong, morph[:-4] + "a", f"{prep} the {root}")
        return noun_phrase(strong, morph[:-4] + "a", "the " + root)
    if morph.startswith("HR/") and sense.startswith(("a ", "an ", "the ")) and "/" not in morph[3:]:
        return noun_phrase(strong, "H" + morph[3:], sense)
    if phrase := re.fullmatch(r"(my|our|your|his|her|their|its) (o|is|are|was|were) (.+)", sense):
        det, verb, root = phrase.groups()
        if pair := noun_phrase(strong, morph, det + " " + root):
            return with_copula(verb, pair)
    for verb in ("will be", "am", "was", "were", "is", "are", "o"):
        if sense.startswith(verb + " ") and (pair := noun_phrase(strong, morph, sense[len(verb) + 1:])):
            return with_copula(verb, pair)


def with_copula(verb, pair):
    fr, es = pair
    vf, ve = {
        "o": ("ô", "oh"), "am": ("suis", "soy"), "is": ("est", "es"), "are": ("sont", "son"),
        "was": ("était", "era"), "were": ("étaient", "eran"), "will be": ("sera", "será"),
    }[verb]
    if es.startswith("en "):
        ve = {"soy": "estoy", "es": "está", "son": "están", "era": "estaba", "eran": "estaban", "será": "estará"}.get(ve, ve)
    return vf + " " + fr, ve + " " + es


def translate(word, en, entries):
    strong = word["strong"].split("/")[-1]
    morph = word["morph"]
    sense = en.lower()
    if pair := REVIEWED_FORMS.get((word["strong"], morph, sense)):
        return pair
    if pair := adjective(morph, sense):
        return pair
    if strong == "H5869" and morph.startswith("HR/Ncbdc/Sp"):
        owner = POSSESSIVES.get(morph.split("/Sp")[1])
        if owner and sense == "in " + owner[0] + " view":
            return noun_phrase("H5869", morph, "to " + owner[0] + " eyes")
    if strong == "H6440" and morph.startswith("HR/Ncbpc/Sp"):
        pronoun = PRONOUNS.get(morph.split("/Sp")[-1])
        if pronoun and sense == "before " + pronoun[0]:
            return "devant " + pronoun[1], "ante " + pronoun[2]
    if morph.startswith("HR/Sp"):
        return suffixed_preposition(morph, sense)
    if strong == "G3588" and morph.startswith("T-") and sense in ARTICLES:
        case, number, gender = morph[2:5]
        if (sense == "of the" and case != "G") or (sense == "to the" and case != "D"):
            return
        forms = ARTICLES[sense]
        masculine, feminine = forms[2:] if number == "P" else forms[:2]
        return feminine if gender == "F" else masculine
    if strong == "G3056" and sense == "word":
        return "parole", "palabra"
    if strong == "G5076" and sense == "tetrarch":
        return "tétrarque", "tetrarca"
    if strong == "G2962G" and sense == "to lord" and morph.startswith("N-DS"):
        return "au Seigneur", "al Señor"
    if strong == "G1510":
        sense = re.sub(r"^(i|you|he|she|it|we|they) ", "", sense)
    if (strong, morph, sense) in VERBS:
        return VERBS[strong, morph, sense]
    if (strong, sense) in SENSES:
        return SENSES[strong, sense]
    if pair := substantive(strong, morph, sense):
        return pair
    if pair := nominal_clause(strong, morph, sense):
        return pair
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
    if morph.startswith("N-") and (strong, morph[3].lower(), sense) in NOUNS:
        return NOUNS[strong, morph[3].lower(), sense][1:]
    return dictionary_phrase(strong, morph, sense, entries) or noun_phrase(strong, morph, sense)


def dictionary_phrase(strong, morph, sense, entries):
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
        if strong == "G0435" and lemma == "man":
            return "de l’homme", "del hombre"
        prefix = "d’" if ELISION.match(fr) else "de "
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


def negative_existence(left, right):
    en, fr, es = right
    if en == "is one":
        left[1] = left[1].removesuffix(" pas")
        right[1:] = ["personne", "nadie"]
    elif en == "is like it":
        left[1] = left[1].removesuffix(" pas")
        right[1:] = ["rien de tel", "nada igual"]
    elif fr.startswith(("est comme ", "comme ")) and es.startswith(("es como ", "como ")):
        left[1] = left[1].removesuffix(" pas")
        right[1:] = ["personne " + fr.removeprefix("est "), "nadie " + es.removeprefix("es ")]
    elif en == "is a heart":
        right[1:] = ["de discernement", "entendimiento"]
    elif en == "is still more":
        right[1:] = ["d’autre", "más"]
    elif en == "is good":
        left[1] = left[1].removesuffix(" pas")
        right[1:] = ["rien de bon", "nada bueno"]
    elif en == "is one who calls":
        left[1] = left[1].removesuffix(" pas")
        right[1:] = ["personne qui appelle", "quien llame"]
    elif fr.startswith("est ") and es.startswith("es ") and not en.startswith(("is the ", "is with ")):
        noun = re.sub(r"^est (?:une? )?", "", fr)
        right[1] = ("d’" if ELISION.match(noun) else "de ") + noun
        right[2] = re.sub(r"^es (?:una? )?", "", es)


def hebrew_expression(first, second, left, right):
    if first == "H3701" and left[0] == "for money" and right[0] == "full":
        left[1:] = ["au prix", "por el precio"]
        right[1:] = ["fort", "completo"]
    elif first == "H6256" and left[0] == "about the time":
        if right[0] == "living":
            left[1:] = ["vers cette époque", "por estas fechas"]
            right[1:] = ["l’an prochain", "el año próximo"]
        elif right[0] == "this":
            left[1:] = ["vers la même heure", "a la misma hora"]
            right[1:] = ["qu’aujourd’hui", "que hoy"]
        else:
            left[1:] = ["au moment où", "cuando"]
    elif (first, second) == ("H3318", "H4264") and right[0] == "a camp":
        right[1:] = ["en campagne", "en campaña"]
    elif (first, second) == ("H1653", "H369") and right[0] == "there not":
        left[1:] = ["mais de pluie", "pero lluvia"]
        right[1:] = ["il n’y en a pas", "no hay"]
    elif left[0] == "men of" and right[0] == "number":
        left[1:] = ["des hommes en", "hombres en"]
        right[1:] = ["petit nombre", "escaso número"]
    elif left[0] == "to house of" and right[0].endswith((" ancestors", " fathers")):
        left[1:] = ["selon la maison de", "según la casa de"]
    elif left[0] == "to" and right[0] == "river of" and first == "H413":
        left[1:] = ["près du", "junto al"]
    elif left[0] == "and you" and right[0] == "if" and left[1] == "et tu":
        left[1] = "et toi"
    elif left[0] == "was over" and right[0] in {"the overseers", "the army", "the house", "the work"}:
        left[1:] = ["était à la tête de", "estaba al frente de"]
    elif first == "H5921" and second == "H3588" and left[0] == "on" and right[0] == "for":
        left[1:] = ["du fait", "debido a"]
        right[1:] = ["que", "que"]
    elif (first, second) == ("H310", "H3651") and right[0] == "thus":
        if left[0] == "from after":
            left[1:] = ["après", "después de"]
        right[1:] = ["cela", "esto"]
    elif first == second == "H1755" and right[0] in {"and a generation", "and generation", "generation", "to generation"}:
        if left[0] in {"in a generation", "to a generation", "from generation", "is to a generation"}:
            left[1:] = ["est de génération", "es de generación"] if left[0].startswith("is ") else ["de génération", "de generación"]
            right[1:] = ["en génération", "en generación"]
    elif first == "H369" and left[1].endswith("il n’y a pas") and left[2].endswith("no hay"):
        negative_existence(left, right)


def hebrew_head(word, gloss):
    if not gloss or len(gloss) != 3:
        return
    noun = re.search(r"N[cg]([mfb])([sp])[ac](?:/Sp...)?$", word["morph"])
    if not noun:
        return
    sense = re.sub(r"^(?:and )?(?:is |are |was |were )?", "", gloss[0].lower())
    phrase = NOUN_PHRASE.fullmatch(sense)
    if not phrase:
        return
    form = NOUNS.get((word["strong"].split("/")[-1], noun[2], phrase[3]))
    if form and all(value.lower().removesuffix(" de").endswith(root.lower()) for value, root in zip(gloss[1:], form[1:])):
        return form


def agree_passive(words, row, i):
    verb = row[i]
    if not verb or len(verb) != 3 or not verb[0].startswith("it "):
        return
    if not re.fullmatch(r"il (?:est|fut|sera) \w+", verb[1]) or not re.fullmatch(r"(?:es|fue|será) \w+o", verb[2]):
        return
    previous = i - 1
    if i >= 2 and words[previous]["morph"] == "HNp" and words[i - 2]["morph"].endswith("sc"):
        previous -= 1
    for j in (previous, i + 1):
        if j < 0 or j >= len(row) or not re.fullmatch(r"H(?:C/)?(?:Td/)?Nc[fb]s[ac]", words[j]["morph"]):
            continue
        head = hebrew_head(words[j], row[j])
        if head:
            if head[0][0] == "f":
                verb[1] = "elle" + verb[1][2:] + "e"
            if head[0][1] == "f":
                verb[2] = verb[2][:-1] + "a"
            return


def agree_greek_passive(words, row, i):
    verb = row[i]
    if not verb or len(verb) != 3:
        return
    if not re.fullmatch(r"(?:soit|est|sera|fut|a été) \w+é", verb[1]) or not re.fullmatch(r"(?:sea|es|será|fue|ha sido) \w+o", verb[2]):
        return
    start = i + 1
    if start < len(row) and words[start]["morph"].startswith("T-NS"):
        start += 1
    if start < len(row) and words[start]["morph"].startswith("N-NS"):
        if any(w["morph"].startswith("N-NS") for w in words[max(0, i - 4):i]):
            return
    for j in (start, *range(i - 1, max(-1, i - 7), -1)):
        if j >= len(row):
            continue
        morph = words[j]["morph"]
        if j < i and (morph.startswith("V-") or words[j]["strong"] == "G2443"):
            return
        if not morph.startswith("N-NS"):
            continue
        noun = row[j]
        if noun and len(noun) == 3:
            gender = NOUN_GENDERS.get((noun[1].lower(), noun[2].lower()))
            if gender:
                if gender[0] == "f":
                    verb[1] += "e"
                if gender[1] == "f":
                    verb[2] = verb[2][:-1] + "a"
        return


def agree_dative(word, gloss, previous):
    strong = re.sub(r"^(G[0-9]{4})[A-Z]$", r"\1", word["strong"])
    if word["morph"][3] == "S" and strong not in {"G0444", "G0435", "G0266", "G1343", "G4335", "G0572", "G0766", "G0458", "G3874"}:
        return
    noun = gloss[0][3:].lower()
    form = NOUNS.get((strong, word["morph"][3].lower(), noun))
    if not form or gloss[1:] not in (["à " + form[1], "a " + form[2]], ["aux " + form[1], "a los " + form[2]]):
        return
    pair = noun_phrase(strong, word["morph"], "to the " + noun)
    if not pair:
        return
    if previous and len(previous) == 3 and previous[0].lower() == "the":
        previous[1:] = [value.removesuffix(root).rstrip() for value, root in zip(pair, form[1:])]
        gloss[1:] = form[1:]
    else:
        gloss[1:] = pair


def agree_neighbors(words, row):
    for i, word in enumerate(words):
        gloss = row[i]
        if word["morph"].startswith("N-D") and gloss and len(gloss) == 3 and gloss[0].lower().startswith("to "):
            agree_dative(word, gloss, row[i - 1] if i else None)
        if re.fullmatch(r"V-2?.P.-3S", word["morph"]):
            agree_greek_passive(words, row, i)
        elif re.fullmatch(r"HV[NPu][pi]3fs", word["morph"]):
            agree_passive(words, row, i)
        if word["morph"] != "HR/Ncmpc" or i + 1 >= len(row) or words[i + 1]["morph"] != "HNp":
            continue
        gloss = row[i]
        if gloss and len(gloss) == 3 and gloss[0] in {"of descendants of", "of sons of", "of kings of"}:
            if pair := noun_phrase(word["strong"].split("/")[-1], word["morph"], "of the " + gloss[0][3:]):
                gloss[1:] = pair
    for i, (left, right) in enumerate(zip(row, row[1:])):
        if not left or not right or len(left) != 3 or len(right) != 3:
            continue
        if i and right[0] == "one" and words[i + 1]["strong"] == "H259":
            first = row[i - 1]
            if first and first[0].endswith(" of") and re.search(r"\ba(?:n)? ", first[0]) and words[i]["morph"].startswith("HNc"):
                if head := hebrew_head(words[i - 1], first):
                    right[1:] = ["une seule" if head[0][0] == "f" else "un seul", "una sola" if head[0][1] == "f" else "uno solo"]
        if words[i]["strong"] == "H835" and left[0] == "how blessed":
            if head := hebrew_head(words[i + 1], right):
                left[1:] = ["heureuse" if head[0][0] == "f" else "heureux", "dichosa" if head[0][1] == "f" else "dichoso"]
        if right[0] == "one" and words[i + 1]["morph"].startswith("HTd/Ac"):
            if head := hebrew_head(words[i], left):
                right[1:] = ["une" if head[0][0] == "f" else "un", "una" if head[0][1] == "f" else "un"]
        if words[i]["strong"].startswith("H"):
            hebrew_expression(words[i]["strong"].split("/")[-1], words[i + 1]["strong"].split("/")[-1], left, right)
        if left[0].lower() in {"at the time", "and at the time"} and "moment" in left[1] and right[0] == "that":
            left[1] = left[1].replace("ce moment-là", "ce moment")
            left[2] = left[2].replace("aquel momento", "el momento")
            right[1:] = ["-là", "aquel"]
        if left[0].endswith("son of") and right[0].lower() in CARDINALS:
            if any(g and g[0] in {"years", "year"} for g in row[i + 2:i + 6]):
                if left[0] == "was a son of":
                    left[1:] = ["avait", "tenía"]
                elif left[0] == "from a son of":
                    left[1:] = ["à partir de", "a partir de"]
                elif left[0] == "a son of":
                    left[1:] = ["âgé de", "de"]
        if left[0].endswith("of people of") and words[i + 1]["morph"] == "HNp":
            left[1] = left[1].replace("de peuple de", "du peuple de")
            left[2] = left[2].replace("de pueblo de", "del pueblo de")
        if left[0] == "among all" and right[0] == "flesh":
            left[1:] = ["parmi toute", "entre toda"]
        if right[0].startswith("was ") and words[i + 1]["morph"].startswith("HAc"):
            if any(g and g[0].endswith(("length of", "breadth of", "height of", "width of", "depth of")) for g in row[max(0, i - 5):i + 1]):
                right[1] = right[1].replace("était ", "était de ", 1)
                right[2] = right[2].replace("era ", "era de ", 1)
        if words[i]["strong"] == "G4100" and right[0] == "on":
            right[1:] = ["en", "en"]
        if right[0] == "and its daughters" and left[0][0].isupper():
            right[1:] = ["et ses villages", "y sus aldeas"]
        if i and row[i - 1] and [row[i - 1][0], left[0], right[0]] == ["what", "is to me", "and to you"]:
            address = {"HC/R/Sp2fs": ("avec toi", "contigo"), "HC/R/Sp2mp": ("avec vous", "con vosotros")}
            if pair := address.get(words[i + 1]["morph"]):
                row[i - 1][1:] = ["que", "qué"]
                left[1:] = ["puis-je avoir en commun", "tengo que ver"]
                right[1:] = pair
        if left[1] == "de" and re.match("[AEIOUÉ]", right[1]) and right[0][0].isupper():
            left[1] = "d’"
        if words[i]["strong"] == "G3588" and words[i + 1]["strong"] == "G3759" and left[0].lower() == "the":
            left[1:] = ["le", "el"]
        if words[i]["strong"] == "G5101" and left[1] == "quoi" and words[i + 1]["morph"] == "N-" + words[i]["morph"][2:]:
            if gender := NOUN_GENDERS.get((right[1].lower(), right[2].lower())):
                left[1] = ("quelle" if gender[0] == "f" else "quel") + ("s" if words[i]["morph"][3] == "P" else "")
        if words[i]["morph"] in {"HAamsa", "HAafsa"} and left[0].startswith("is "):
            adj = left[0][3:]
            head = hebrew_head(words[i + 1], right)
            if head and re.match(r"HNc[" + words[i]["morph"][3] + "b]s", words[i + 1]["morph"]) and (base := adjective(words[i]["morph"], adj)):
                for lang, gender in enumerate(head[0]):
                    prefix = ("est ", "es ")[lang]
                    if left[lang + 1] == prefix + base[lang]:
                        left[lang + 1] = prefix + adjective_form(adj, False, gender == "f")[lang]
        if words[i]["strong"].split("/")[-1] == "H3605" and left[0].lower().endswith("all") and not left[2].endswith("en total"):
            if tuple(right[1:]) == ("habitants de", "habitantes de") and left[0] == "all":
                left[1:] = ["tous les", "todos los"]
            elif left[1:] == ["le tout", "el todo"] and right[0].startswith(("were ", "are ")):
                left[1:] = ["tous", "todos"]
            elif right[0].endswith(" of") and re.fullmatch(r"HNc[mfb]pc", words[i + 1]["morph"]):
                if head := hebrew_head(words[i + 1], right):
                    fr = "toutes les" if head[0][0] == "f" else "tous les"
                    es = "todas las" if head[0][1] == "f" else "todos los"
                    left[1] = re.sub(r"\b(?:tout|tous|toutes?)$", fr, left[1])
                    left[2] = re.sub(r"\btod[oa]s?$", es, left[2])
            elif right[1:] == ["ses ustensiles", "sus utensilios"]:
                left[1:] = ["tous", "todos"]
        if words[i]["strong"].split("/")[-1] == "H3605" and re.match(r"^(?:the|my|your|his|her|our|their|its) ", right[0].lower()):
            fr = re.sub(r"^(?:l’|\w+ )", "", right[1].lower())
            es = re.sub(r"^\w+ ", "", right[2].lower())
            gender = NOUN_GENDERS.get((fr, es))
            if gender and re.search(r"\ball$", left[0].lower()):
                plural = right[1].startswith(("les ", "mes ", "tes ", "ses ", "nos ", "vos ", "leurs "))
                fr_all = ("tous", "toutes") if plural else ("tout", "toute")
                es_all = ("todos", "todas") if plural else ("todo", "toda")
                left[1] = re.sub(r"\b(?:tout|tous|toutes?)$", fr_all[gender[0] == "f"], left[1])
                left[2] = re.sub(r"\btod[oa]s?$", es_all[gender[1] == "f"], left[2])
        morph = words[i + 1]["morph"]
        modifier = re.fullmatch(r"H(?:Td/)?A[aoc]([mf])([sp])[ac]", morph)
        if modifier and re.search(r"N[cg][" + modifier[1] + "b]" + modifier[2] + "a$", words[i]["morph"]):
            head = hebrew_head(words[i], left)
            adj = right[0].lower()
            if head and adj == "one" and re.search(r"\ban? ", left[0].lower()):
                right[1:] = ["seule" if head[0][0] == "f" else "seul", "sola" if head[0][1] == "f" else "solo"]
            elif head and adj in ADJECTIVES and right[1:] == list(adjective(morph, adj) or ()):
                for lang, gender in enumerate(head[0]):
                    right[lang + 1] = adjective_form(adj, modifier[2] == "p", gender == "f")[lang]
        if morph.startswith("HTd/Pp3") and right[0] == "that":
            if head := hebrew_head(words[i], left):
                gender, fr, _ = head
                if morph.endswith("s"):
                    right[1:] = ["celle-là" if gender[0] == "f" else "celui-là", "esa" if gender[1] == "f" else "ese"]
                else:
                    right[1:] = ["celles-là" if gender[0] == "f" else "ceux-là", "esas" if gender[1] == "f" else "esos"]
        if morph.startswith("HTd/Pdx") and right[0] in {"this", "these"}:
            if head := hebrew_head(words[i], left):
                gender, fr, _ = head
                if right[0] == "these":
                    right[1:] = ["ces", "estas" if gender[1] == "f" else "estos"]
                else:
                    right[1:] = ["cette" if gender[0] == "f" else "cet" if ELISION.match(fr) else "ce",
                                 "esta" if gender[1] == "f" else "este"]
        if left[1:] == ["toutes choses", "todas las cosas"] and words[i + 1]["morph"] == "A-NPN":
            if pair := adjective("A-NPF", right[0].lower()):
                right[1:] = pair


def agree_articles(words, row):
    for i, word in enumerate(words[:-1]):
        if word["strong"] != "G3588" or not word["morph"].startswith("T-"):
            continue
        article, noun = row[i], row[i + 1]
        if not article or len(article) != 3 or not noun:
            continue
        sense = article[0].lower()
        prefix = sense.removesuffix(" the")
        prefixed = sense.endswith(" the") and prefix in {"in", "on", "for", "with", "by", "than"}
        forms = ARTICLES.get("the" if prefixed else sense)
        head = words[i + 1]
        agreement = word["morph"][2:5]
        if i >= 2 and sense == "the" and head["morph"].startswith(("PREP", "A-" + agreement)):
            if words[i - 1]["morph"].startswith("N-" + agreement) and row[i - 2] and row[i - 2][0].lower() == "the" and len(row[i - 2]) == 3:
                fr, es = row[i - 2][1:]
                if fr == "l’" and row[i - 1] and len(row[i - 1]) == 3:
                    gender = NOUN_GENDERS.get(tuple(value.lower() for value in row[i - 1][1:]))
                    if gender:
                        fr = "la" if gender[0] == "f" else "le"
                if fr in {"le", "la"} and len(noun) == 3 and ELISION.match(noun[1]):
                    fr = "l’"
                article[1:] = [fr, es]
                if article[1:] == ["les", "las"] and noun[0] == "outer" and len(noun) == 3:
                    noun[1:] = ["extérieures", "exteriores"]
        noun_index = i + 1
        if head["morph"].startswith("A-" + agreement) and len(noun) == 3 and i + 2 < len(row):
            if words[i + 2]["morph"].startswith("N-" + agreement):
                noun_index = i + 2
                head, noun = words[noun_index], row[noun_index]
        if not forms or not noun or not head["morph"].startswith("N-" + word["morph"][2:4]):
            continue
        if len(noun) == 3:
            fr = re.sub(r"^(de |d’|à |du |au |la |le |une? )", "", noun[1].lower())
            es = re.sub(r"^(de |a |del |al |la |el |una? )", "", noun[2].lower())
            gender = NOUN_GENDERS.get((fr, es))
        else:
            root = re.sub(r"^(let |of |to )| (?:be|is|are|was|were)$", "", noun[0].lower())
            form = NOUNS.get((head["strong"], head["morph"][3].lower(), root))
            if not form:
                continue
            gender, fr, es = form
        if not gender:
            continue
        plural = word["morph"][3] == "P"
        fr_plural = plural or fr in {"ténèbres", "pleurs"}
        es_plural = plural or es == "tinieblas"
        if noun_index == i + 2:
            modifier = row[i + 1]
            adj = modifier[0].lower()
            if adj in ADJECTIVES and modifier[1:] == list(adjective(words[i + 1]["morph"], adj) or ()):
                modifier[1] = adjective_form(adj, fr_plural, gender[0] == "f")[0]
                modifier[2] = adjective_form(adj, es_plural, gender[1] == "f")[1]
                if not es_plural and modifier[2] == "grande":
                    modifier[2] = "gran"
                elif not es_plural and gender[1] == "m" and modifier[2] in {"bueno", "malo", "primero", "tercero"}:
                    modifier[2] = modifier[2][:-1]
            fr, es = modifier[1:]
        fr_article = forms[2 * fr_plural + (gender[0] == "f")][0]
        feminine = gender[1] == "f" and (es_plural or es.split()[0] not in STRESSED_A)
        es_article = forms[2 * es_plural + feminine][1]
        if not fr_plural and ELISION.match(fr):
            fr_article = {"of the": "de l’", "to the": "à l’"}.get(sense, "l’")
        if sense == "on the" and noun[0].lower() == "day" and row[i + 1][0].lower() in {"first", "second", "third", "last"}:
            fr_article, es_article = "le", "el"
        elif prefixed:
            if " " not in article[1] or " " not in article[2]:
                continue
            fr_article = article[1].rsplit(" ", 1)[0] + " " + fr_article
            es_article = article[2].rsplit(" ", 1)[0] + " " + es_article
        article[1:] = [fr_article, es_article]
        for j in (i - 1, noun_index + 1):
            if j < 0 or j >= len(row) or words[j]["morph"] != "D-" + agreement:
                continue
            modifier = row[j]
            if not modifier or len(modifier) != 3 or modifier[0].lower() not in {"this", "these", "that", "those"}:
                continue
            singular = "cette" if gender[0] == "f" else "cet" if ELISION.match(fr) else "ce"
            modifier[1] = "ces" if fr_plural else singular
            distal = modifier[0].lower() in {"that", "those"}
            demonstratives = ("ese", "esa", "esos", "esas") if distal else ("este", "esta", "estos", "estas")
            modifier[2] = demonstratives[2 * es_plural + (gender[1] == "f")]


TEEN_UNITS = {
    "thir-": "three", "four-": "four", "fif-": "five", "six-": "six",
    "seven-": "seven", "eight-": "eight", "nine-": "nine",
}
TEEN_PREFIXES = {
    "": ("", ""),
    "about": ("environ ", "unos "),
    "for": ("pendant ", "durante "),
    "in": ("en ", "en "),
    "on": ("le ", "el "),
    "on day": ("le jour ", "el día "),
    "is on": ("c’est le ", "es el "),
    "was": ("était ", "era "),
    "were": ("étaient ", "eran "),
    "will be": ("sera ", "será "),
    "will be on": ("ce sera le ", "será el "),
}


def split_number(left, right):
    if right != ["teen"] or not left or len(left) != 1:
        return
    prefix, _, fragment = left[0].lower().rpartition(" ")
    unit = TEEN_UNITS.get(fragment)
    start = prefix.removeprefix("and").strip()
    if not unit or start not in TEEN_PREFIXES:
        return
    fr, es = TEEN_PREFIXES[start]
    if prefix.startswith("and"):
        fr, es = "et " + fr, "y " + es
    left[:] = [left[0][:-len(fragment)] + unit, fr + CARDINALS[unit][0], es + CARDINALS[unit][1]]
    right[:] = ["plus ten", "plus dix", "más diez"]
    return True


def hebrew_glosses(index, book, verse):
    key = book["usfx"], verse["chapter"], verse["verse"]
    words = verse["words"]
    consonants = [CONSONANTS.sub("", word["text"]) for word in words]

    def lookup(position, text):
        return index.get(((*key, position), text), (None, False))

    aligned = [lookup(i, text)[0] for i, text in enumerate(consonants, 1)]
    occupied = {i for i, gloss in enumerate(aligned, 1) if gloss}
    offset = 0
    for i, word in enumerate(words):
        source = i + 1 - offset
        if i + 1 < len(words) and word["text"] == word["text_no_nikud"]:
            gloss, qere = lookup(source, consonants[i + 1])
            if qere and gloss:
                offset += 1
                continue
        if offset and not aligned[i] and source not in occupied:
            aligned[i] = lookup(source, consonants[i])[0]
    return aligned


def build_book(book, index, entries, counts, approvals):
    result = {}
    for verse in verses(book):
        ch, vs = verse["chapter"], verse["verse"]
        row = []
        reviewed_pairs = {}
        if book.get("tagnt"):
            glosses = [index.get(word["ref"]) for word in verse["words"]]
        else:
            glosses = hebrew_glosses(index, book, verse)
        for pos, word in enumerate(verse["words"], start=1):
            counts["total"] += 1
            en = glosses[pos - 1]
            if not en:
                row.append(None)
                continue
            ref = book["id"], ch, vs, pos
            form = word["strong"], word["morph"], en.lower()
            pair = REVIEWED_FR_ES.get(ref) or translate(word, en, entries)
            if not pair:
                pair = (
                    name_phrase(word["strong"], word["morph"], en)
                    or verb_phrase(word["morph"], en.lower())
                    or particle_phrase(*form)
                    or adjective_phrase(word["morph"], en.lower())
                    or determined_adjective(word["morph"], en.lower())
                    or quantifier(*form)
                )
            en = REVIEWED_EN.get(ref, en)
            counts["reviewed_en" if ref in REVIEWED_EN else "step"] += 1
            if pair and (ref in REVIEWED_FR_ES or form in REVIEWED_FORMS):
                reviewed_pairs[pos - 1] = pair
            row.append([en, *pair] if pair else [en])
        if book.get("tagnt"):
            greek_possessives(verse["words"], row)
            agree_articles(verse["words"], row)
        else:
            for i, (left, right) in enumerate(zip(row, row[1:])):
                if not left or not right:
                    continue
                words = verse["words"]
                if words[i + 1]["strong"] == "H6240" and split_number(left, right):
                    counts["step"] -= 2
                    counts["reviewed_en"] += 2
                if joined := joined_name(words[i], words[i + 1], left[0], right[0]):
                    right[0] = joined
                    counts["step"] -= 1
                    counts["reviewed_en"] += 1
                if left[0].lower() == "in-" and right[0].lower() == "deed" and len(left) == len(right) == 1:
                    left.extend(("en", "en"))
                    right.extend(("effet", "efecto"))
                if left == ["there-"] and right in (["-fore"], ["fore"]):
                    left[:] = ["for", "pour", "por"]
                    right[:] = ["this reason", "cette raison", "esta razón"]
                    counts["step"] -= 2
                    counts["reviewed_en"] += 2
                    reviewed_pairs[i] = tuple(left[1:])
                    reviewed_pairs[i + 1] = tuple(right[1:])
        agree_neighbors(verse["words"], row)
        revise_particles(verse["words"], row)
        revise_verbs(verse["words"], row)
        for i, gloss in enumerate(row):
            if (f"{ch}:{vs}", i) in approvals:
                counts["model_d60"] += 1
            elif gloss and len(gloss) == 3:
                reviewed = reviewed_pairs.get(i) == tuple(gloss[1:])
                counts["reviewed_pair" if reviewed else "rules"] += 1
        if any(row):
            result[f"{ch}:{vs}"] = row
    return result


def main():
    from scripts.dict.ai_regloss import apply_review, reviewed

    approvals = reviewed()
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path)
    index = step_index(parser.parse_args().source_dir)
    entries = json.loads((INTERLINEAR / "entries.json").read_bytes())
    totals = {"OT": Counter(), "NT": Counter()}
    output = INTERLINEAR / "books"
    output.mkdir(exist_ok=True)
    for book in load_books():
        counts = totals["NT" if book.get("tagnt") else "OT"]
        changes = approvals.pop(book["id"], {})
        result = build_book(book, index, entries, counts, changes)
        apply_review(book, result, changes)
        path = output / f"{book['id']}.json"
        path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    if approvals:
        raise ValueError(f"Unknown reviewed books: {list(approvals)}")
    totals["all"] = totals["OT"] + totals["NT"]
    for testament, counts in totals.items():
        counts["en"] = counts["step"] + counts["reviewed_en"]
        counts["fr_es"] = counts["rules"] + counts["reviewed_pair"] + counts["model_d60"]
        for source, count in sorted(counts.items()):
            print(f"{testament} {source} {count} ({count/counts['total']:.4%})")


if __name__ == "__main__":
    main()
