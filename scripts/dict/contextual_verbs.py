import csv
import re
from pathlib import Path
from typing import NamedTuple


class Verb(NamedTuple):
    base: str
    past: str
    participle: str
    progressive: str
    fr: str
    fr_participle: str
    fr_future: str
    es: str
    es_participle: str
    es_future: str
    fr_imperfect: str


with Path(__file__).with_suffix(".tsv").open(encoding="utf-8") as source:
    verbs = [Verb(**row) for row in csv.DictReader(source, delimiter="\t")]

BASE = {v.base: v for v in verbs}
PAST = {v.past: v for v in verbs}
PARTICIPLE = {v.participle: v for v in verbs}
PROGRESSIVE = {v.progressive: v for v in verbs}
PERSON = {"i": 0, "you": 1, "he": 2, "she": 2, "it": 2, "we": 3, "they": 5}
FRENCH = ("je", "tu", "il", "nous", "vous", "ils")
AVOIR = ("ai", "as", "a", "avons", "avez", "ont")
ETRE = ("suis", "es", "est", "sommes", "êtes", "sont")
HABER = ("he", "has", "ha", "hemos", "habéis", "han")
FUTURE_FR = ("ai", "as", "a", "ons", "ez", "ont")
FUTURE_ES = ("é", "ás", "á", "emos", "éis", "án")
PRETERITE = {
    "ir": ("fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"),
    "ver": ("vi", "viste", "vio", "vimos", "visteis", "vieron"),
    "dar": ("di", "diste", "dio", "dimos", "disteis", "dieron"),
    "hacer": ("hice", "hiciste", "hizo", "hicimos", "hicisteis", "hicieron"),
    "oír": ("oí", "oíste", "oyó", "oímos", "oísteis", "oyeron"),
    "caer": ("caí", "caíste", "cayó", "caímos", "caísteis", "cayeron"),
    "creer": ("creí", "creíste", "creyó", "creímos", "creísteis", "creyeron"),
}
STRONG_STEMS = {
    "tener": "tuv", "poner": "pus", "venir": "vin", "decir": "dij", "traer": "traj",
    "bendecir": "bendij", "maldecir": "maldij", "poder": "pud", "mantener": "mantuv", "introducir": "introduj",
}
THIRD_PERSON_STEMS = {
    "medir": "mid", "advertir": "advirt", "morir": "mur", "servir": "sirv", "repetir": "repit",
    "despedir": "despid", "perseguir": "persigu", "concebir": "concib",
}


def preterite(verb, person):
    if verb in PRETERITE:
        return PRETERITE[verb][person]
    if stem := STRONG_STEMS.get(verb):
        if stem.endswith("j") and person == 5:
            return stem + "eron"
        return stem + ("e", "iste", "o", "imos", "isteis", "ieron")[person]
    stem = verb[:-2]
    if verb.endswith("ar"):
        if person == 0:
            stem = stem[:-1] + {"c": "qu", "g": "gu", "z": "c"}.get(stem[-1], stem[-1])
        return stem + ("é", "aste", "ó", "amos", "asteis", "aron")[person]
    if person in (2, 5):
        if stem.endswith("u") and not stem.endswith("gu"):
            return stem + ("yó" if person == 2 else "yeron")
        stem = THIRD_PERSON_STEMS.get(verb, stem)
    return stem + ("í", "iste", "ió", "imos", "isteis", "ieron")[person]


def subject_form(morph, subject):
    person = PERSON[subject]
    form = re.search(r"([123])([mfc]?)([sp])(?:/|$)", morph.lower())
    if form:
        index = int(form[1]) - 1 + (3 if form[3] == "p" else 0)
        if person != index and not (subject == "you" and index == 4):
            return
        person = index
    elif subject == "you":
        return
    feminine = subject == "she" or (subject == "they" and form and form[2] == "f")
    if feminine:
        return person, "elle" if person == 2 else "elles"
    return person, FRENCH[person]


def participle(part, feminine, plural):
    if feminine:
        part += "e"
    if plural and not part.endswith(("s", "x")):
        part += "s"
    return part


def imperfect_fr(stem, ending):
    if ending.startswith("a"):
        if stem.endswith("g"):
            stem += "e"
        elif stem.endswith("c"):
            stem = stem[:-1] + "ç"
    return stem + ending


def imperfect_es(verb, person):
    if verb == "ir":
        return ("iba", "ibas", "iba", "íbamos", "ibais", "iban")[person]
    if verb.endswith("ar"):
        return verb[:-2] + ("aba", "abas", "aba", "ábamos", "abais", "aban")[person]
    stem = "ve" if verb == "ver" else verb[:-2]
    return stem + ("ía", "ías", "ía", "íamos", "íais", "ían")[person]


PRESENT = {
    "be able": ("peux peux peut pouvons pouvez peuvent", "puedo puedes puede podemos podéis pueden"),
    "be afraid": ("ai as a avons avez ont", "tengo tienes tiene tenemos tenéis tienen"),
    "rejoice": ("réjouis réjouis réjouit réjouissons réjouissez réjouissent", "alegro alegras alegra alegramos alegráis alegran"),
    "stand": ("tiens tiens tient tenons tenez tiennent", "mantengo mantienes mantiene mantenemos mantenéis mantienen"),
    "draw near": ("approche approches approche approchons approchez approchent", "acerco acercas acerca acercamos acercáis acercan"),
    "know": ("sais sais sait savons savez savent", "sé sabes sabe sabemos sabéis saben"),
    "come": ("viens viens vient venons venez viennent", "vengo vienes viene venimos venís vienen"),
    "go": ("vais vas va allons allez vont", "voy vas va vamos vais van"),
    "see": ("vois vois voit voyons voyez voient", "veo ves ve vemos veis ven"),
    "say": ("dis dis dit disons dites disent", "digo dices dice decimos decís dicen"),
    "give": ("donne donnes donne donnons donnez donnent", "doy das da damos dais dan"),
    "do": ("fais fais fait faisons faites font", "hago haces hace hacemos hacéis hacen"),
    "make": ("fais fais fait faisons faites font", "hago haces hace hacemos hacéis hacen"),
    "speak": ("parle parles parle parlons parlez parlent", "hablo hablas habla hablamos habláis hablan"),
    "hear": ("entends entends entend entendons entendez entendent", "oigo oyes oye oímos oís oyen"),
    "live": ("vis vis vit vivons vivez vivent", "vivo vives vive vivimos vivís viven"),
    "serve": ("sers sers sert servons servez servent", "sirvo sirves sirve servimos servís sirven"),
    "believe": ("crois crois croit croyons croyez croient", "creo crees cree creemos creéis creen"),
    "take": ("prends prends prend prenons prenez prennent", "tomo tomas toma tomamos tomáis toman"),
    "love": ("aime aimes aime aimons aimez aiment", "amo amas ama amamos amáis aman"),
    "eat": ("mange manges mange mangeons mangez mangent", "como comes come comemos coméis comen"),
    "drink": ("bois bois boit buvons buvez boivent", "bebo bebes bebe bebemos bebéis beben"),
    "fear": ("crains crains craint craignons craignez craignent", "temo temes teme tememos teméis temen"),
    "go up": ("monte montes monte montons montez montent", "subo subes sube subimos subís suben"),
    "go out": ("sors sors sort sortons sortez sortent", "salgo sales sale salimos salís salen"),
    "go down": ("descends descends descend descendons descendez descendent", "bajo bajas baja bajamos bajáis bajan"),
    "seek": ("cherche cherches cherche cherchons cherchez cherchent", "busco buscas busca buscamos buscáis buscan"),
    "hate": ("déteste détestes déteste détestons détestez détestent", "odio odias odia odiamos odiáis odian"),
    "walk": ("marche marches marche marchons marchez marchent", "camino caminas camina caminamos camináis caminan"),
    "keep": ("garde gardes garde gardons gardez gardent", "guardo guardas guarda guardamos guardáis guardan"),
    "write": ("écris écris écrit écrivons écrivez écrivent", "escribo escribes escribe escribimos escribís escriben"),
    "judge": ("juge juges juge jugeons jugez jugent", "juzgo juzgas juzga juzgamos juzgáis juzgan"),
    "call": ("appelle appelles appelle appelons appelez appellent", "llamo llamas llama llamamos llamáis llaman"),
    "dwell": ("habite habites habite habitons habitez habitent", "habito habitas habita habitamos habitáis habitan"),
    "receive": ("reçois reçois reçoit recevons recevez reçoivent", "recibo recibes recibe recibimos recibís reciben"),
    "understand": ("comprends comprends comprend comprenons comprenez comprennent", "comprendo comprendes comprende comprendemos comprendéis comprenden"),
    "ask": ("demande demandes demande demandons demandez demandent", "pregunto preguntas pregunta preguntamos preguntáis preguntan"),
    "bring": ("apporte apportes apporte apportons apportez apportent", "traigo traes trae traemos traéis traen"),
    "teach": ("enseigne enseignes enseigne enseignons enseignez enseignent", "enseño enseñas enseña enseñamos enseñáis enseñan"),
    "find": ("trouve trouves trouve trouvons trouvez trouvent", "encuentro encuentras encuentra encontramos encontráis encuentran"),
    "remain": ("reste restes reste restons restez restent", "permanezco permaneces permanece permanecemos permanecéis permanecen"),
}
THIRD_PERSON = {
    re.sub(r"^\w+", lambda m: m[0] + ("es" if m[0].endswith(("o", "ch", "s")) else "s"), base): BASE[base]
    for base in PRESENT if not base.startswith("be ")
}


DIRECT_OBJECTS = {
    "put", "give", "make", "do", "send", "bring", "take", "kill", "eat", "strike",
    "bring out", "find", "strike down", "serve", "appoint", "bless", "deliver", "see",
    "destroy", "lead", "surround", "throw", "seek", "set", "gather", "cover",
    "send away", "put to death", "bring up", "bring back", "let go", "carry", "capture",
    "seize", "forsake", "abandon", "redeem", "consume", "anoint", "reject", "praise",
    "place", "leave", "hide", "help", "bury", "scatter", "pursue", "present", "overlay",
    "love", "burn", "bind", "save", "judge", "hate", "hear", "call", "raise", "keep",
    "choose", "remove", "open", "write", "drink", "wash", "heal", "guard",
    "warn", "cut", "cut off", "slay", "drive out", "take away", "restore", "break",
    "sell", "buy", "build", "lift up", "touch", "cut down", "meet", "devour", "fill",
    "offer", "offer up", "receive", "recognize", "curse", "forget",
}
INDIRECT_OBJECTS = {"command", "answer", "tell", "ask", "show", "forgive", "say", "teach"}


def object_pronouns(morph, verb, target):
    if target == "you":
        if not (suffix := re.search(r"/Sp2[mfc]([sp])$", morph)):
            return
        return ("vous", "os") if suffix[1] == "p" else ("te", "te")
    if target in ("me", "us"):
        return ("me", "me") if target == "me" else ("nous", "nos")
    if target not in ("him", "her", "them", "it"):
        return
    if verb.base in INDIRECT_OBJECTS:
        if target != "it":
            return ("leur", "les") if target == "them" else ("lui", "le")
        return
    if target == "them":
        return "les", "las" if morph.endswith("/Sp3fp") else "los"
    return ("la", "la") if target == "her" else ("le", "lo")


def conjugate(verb, person, pronoun, tense, negative, obj=None):
    reflexive = verb.fr.startswith(("+se ", "+s’"))
    _, _, fr_tail = verb.fr.lstrip("+").removeprefix("se ").removeprefix("s’").partition(" ")
    spanish, _, es_tail = verb.es.partition(" ")
    if reflexive:
        if tense in ("should", "must"):
            return
        spanish = spanish.removesuffix("se")
        obj = ("me", "te", "se", "nous", "vous", "se")[person], ("me", "te", "se", "nos", "os", "se")[person], False
    if tense == "present":
        fr, es = (forms.split()[person] for forms in PRESENT[verb.base])
    elif tense in ("will", "shall"):
        fr = verb.fr_future + FUTURE_FR[person]
        es = verb.es_future + FUTURE_ES[person]
    elif tense == "imperfect":
        fr = imperfect_fr(verb.fr_imperfect, ("ais", "ais", "ait", "ions", "iez", "aient")[person])
        es = imperfect_es(spanish, person)
    elif tense in ("will be", "was", "were", "am", "are", "is"):
        if verb.fr.startswith("+") or fr_tail or es_tail:
            return
        if tense == "will be":
            fr = "ser" + FUTURE_FR[person]
            es = "ser" + FUTURE_ES[person]
        elif tense in ("was", "were"):
            fr = ("fus", "fus", "fut", "fûmes", "fûtes", "furent")[person]
            es = PRETERITE["ir"][person]
        else:
            fr = ETRE[person]
            es = ("soy", "eres", "es", "somos", "sois", "son")[person]
        feminine = pronoun.startswith("elle")
        fr_tail = participle(verb.fr_participle, feminine, person >= 3)
        es_tail = verb.es_participle[:-1] + ("a" if feminine else "o") + ("s" if person >= 3 else "")
    elif tense in ("must", "should"):
        if tense == "must":
            fr = ("dois", "dois", "doit", "devons", "devez", "doivent")[person]
            es = ("debo", "debes", "debe", "debemos", "debéis", "deben")[person]
        else:
            fr = ("devrais", "devrais", "devrait", "devrions", "devriez", "devraient")[person]
            es = ("debería", "deberías", "debería", "deberíamos", "deberíais", "deberían")[person]
        fr_tail, es_tail = verb.fr.lstrip("+"), verb.es
    else:
        etre = verb.fr.startswith("+")
        if tense == "had":
            auxiliary = ("étais", "étais", "était", "étions", "étiez", "étaient") if etre else (
                "avais", "avais", "avait", "avions", "aviez", "avaient"
            )
            es = ("había", "habías", "había", "habíamos", "habíais", "habían")[person]
        else:
            auxiliary = ETRE if etre else AVOIR
            es = HABER[person]
        fr = auxiliary[person]
        part = verb.fr_participle
        if etre:
            part = participle(part, pronoun.startswith("elle"), person >= 3)
        elif obj and verb.base in DIRECT_OBJECTS and not fr_tail.startswith(("sortir", "monter", "entrer")):
            part = participle(part, obj[2], obj[0] in ("les", "nous", "vous"))
        fr_tail = (part + " " + fr_tail).strip()
        if tense in ("past", "did") and spanish == "saber":
            es = imperfect_es(spanish, person)
        elif tense in ("past", "did"):
            es = preterite(spanish, person)
        else:
            es += " " + verb.es_participle
    if obj:
        clitic, spanish_clitic, _ = obj
        if clitic in ("le", "la", "me", "te", "se") and fr[0] in "aeiouéêâîh":
            fr = clitic[0] + "’" + fr
        else:
            fr = clitic + " " + fr
        es = spanish_clitic + " " + es
    vowel = fr[0] in "aeiouéêâîh"
    if negative:
        fr = ("n’" if vowel else "ne ") + fr + " pas"
        es = "no " + es
    prefix = "j’" if pronoun == "je" and vowel and not negative else pronoun + " "
    return (prefix + fr + " " + fr_tail).strip(), (es + " " + es_tail).strip()


CLAUSE = re.compile(
    r"(i|you|he|she|it|we|they) (?:(will be|was|were|is|am|are|will|shall|must|should|had|has|have|did) )?(not )?(.+)"
)


def verb_phrase(morph, sense):
    if not re.match(r"^(?:[HA](?:[^/]+/)*V|V-)", morph):
        return
    if sense.startswith(("and ", "but ", "or ")):
        conjunction, _, rest = sense.partition(" ")
        if pair := verb_phrase(morph, rest):
            fr, es = {"and": ("et", "y"), "but": ("mais", "pero"), "or": ("ou", "o")}[conjunction]
            if es == "y" and re.match(r"h?i(?![aeiou])", pair[1]):
                es = "e"
            if es == "o" and re.match(r"h?o", pair[1]):
                es = "u"
            return fr + " " + pair[0], es + " " + pair[1]
        return
    if sense.startswith("to ") and (v := BASE.get(sense[3:])):
        return v.fr.lstrip("+"), v.es
    if sense.startswith("having ") and (v := PARTICIPLE.get(sense[7:])):
        if v.fr.startswith("+"):
            if form := re.search(r"-[NAVGD]([SP])([MFN])$", morph):
                part = participle(v.fr_participle, form[2] == "F", form[1] == "P")
                if v.fr.startswith(("+se ", "+s’")):
                    fr_tail = v.fr[1:].removeprefix("se ").removeprefix("s’").partition(" ")[2]
                    es_tail = v.es.partition(" ")[2]
                    return f"s’étant {part} {fr_tail}".strip(), f"habiéndose {v.es_participle} {es_tail}".strip()
                es = v.es.replace(v.es.split()[0], v.es_participle, 1)
                return "étant " + part, "habiendo " + es
            return
        fr = v.fr.replace(v.fr.split()[0], v.fr_participle, 1)
        es = v.es.replace(v.es.split()[0], v.es_participle, 1)
        return "ayant " + fr, "habiendo " + es
    if clause := CLAUSE.fullmatch(sense):
        subject, tense, negative, root = clause.groups()
        if tense in ("am", "is", "are", "was", "were") and root in ("afraid", "able"):
            root = "be " + root
            forms = BASE
            tense = "imperfect" if tense in ("was", "were") else "present"
        elif tense in ("am", "is", "are") and root in PROGRESSIVE and PROGRESSIVE[root].base in PRESENT:
            tense, forms = "present", PROGRESSIVE
        elif not tense and root in THIRD_PERSON and subject in ("he", "she", "it"):
            tense, forms = "present", THIRD_PERSON
        elif not tense and root in PRESENT and not root.startswith("be ") and subject in ("i", "we", "you", "they"):
            tense, forms = "present", BASE
        elif tense in ("was", "were") and root in PROGRESSIVE:
            tense, forms = "imperfect", PROGRESSIVE
        elif tense in ("has", "have", "had", "will be", "was", "were", "is", "am", "are"):
            forms = PARTICIPLE
        elif tense:
            forms = BASE
        else:
            forms = PAST
            if root in BASE and not re.search(r"V(?:[A-Za-z][pw]|-2?A)", morph):
                return
        if not (person := subject_form(morph, subject)):
            return
        if v := forms.get(root):
            return conjugate(v, *person, tense or "past", negative)
        if tense in (None, "will", "shall", "had", "has", "have", "did"):
            stem, _, target = root.rpartition(" ")
            v = forms.get(stem)
            if not v or v.base not in DIRECT_OBJECTS | INDIRECT_OBJECTS:
                return
            if not tense and stem in BASE and not re.search(r"V(?:[A-Za-z][pw]|-2?A)", morph):
                return
            if target != "it" and v.base == "bring":
                v = v._replace(fr="amener", fr_participle="amené", fr_future="amèner")
            if obj := object_pronouns(morph, v, target):
                feminine = target == "her" or bool(re.search(r"/Sp[12]f[sp]$|/Sp3fp$", morph))
                return conjugate(v, *person, tense or "past", negative, (*obj, feminine))
