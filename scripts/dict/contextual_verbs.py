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
    "leer": ("leí", "leíste", "leyó", "leímos", "leísteis", "leyeron"),
    "poseer": ("poseí", "poseíste", "poseyó", "poseímos", "poseísteis", "poseyeron"),
    "desposeer": ("desposeí", "desposeíste", "desposeyó", "desposeímos", "desposeísteis", "desposeyeron"),
    "ceñir": ("ceñí", "ceñiste", "ciñó", "ceñimos", "ceñisteis", "ciñeron"),
    "reír": ("reí", "reíste", "rio", "reímos", "reísteis", "rieron"),
    "ser": ("fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"),
    "ir": ("fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"),
    "ver": ("vi", "viste", "vio", "vimos", "visteis", "vieron"),
    "dar": ("di", "diste", "dio", "dimos", "disteis", "dieron"),
    "hacer": ("hice", "hiciste", "hizo", "hicimos", "hicisteis", "hicieron"),
    "oír": ("oí", "oíste", "oyó", "oímos", "oísteis", "oyeron"),
    "caer": ("caí", "caíste", "cayó", "caímos", "caísteis", "cayeron"),
    "creer": ("creí", "creíste", "creyó", "creímos", "creísteis", "creyeron"),
}
STRONG_STEMS = {
    "retener": "retuv", "producir": "produj", "traducir": "traduj", "querer": "quis", "andar": "anduv",
    "disponer": "dispus", "detener": "detuv", "abstener": "abstuv", "obtener": "obtuv",
    "tener": "tuv", "poner": "pus", "venir": "vin", "decir": "dij", "traer": "traj",
    "bendecir": "bendij", "maldecir": "maldij", "poder": "pud", "mantener": "mantuv", "introducir": "introduj",
}
THIRD_PERSON_STEMS = {
    "vestir": "vist", "pedir": "pid", "gemir": "gim", "arrepentir": "arrepint", "dormir": "durm", "hervir": "hirv",
    "medir": "mid", "advertir": "advirt", "morir": "mur", "servir": "sirv", "repetir": "repit",
    "despedir": "despid", "seguir": "sigu", "perseguir": "persigu", "concebir": "concib",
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
    if verb == "ser":
        return ("era", "eras", "era", "éramos", "erais", "eran")[person]
    if verb == "ir":
        return ("iba", "ibas", "iba", "íbamos", "ibais", "iban")[person]
    if verb.endswith("ar"):
        return verb[:-2] + ("aba", "abas", "aba", "ábamos", "abais", "aban")[person]
    stem = "ve" if verb == "ver" else verb[:-2]
    return stem + ("ía", "ías", "ía", "íamos", "íais", "ían")[person]


PRESENT = {
    "have": ("ai as a avons avez ont", "tengo tienes tiene tenemos tenéis tienen"),
    "abide": ("demeure demeures demeure demeurons demeurez demeurent", "permanezco permaneces permanece permanecemos permanecéis permanecen"),
    "exhort": ("exhorte exhortes exhorte exhortons exhortez exhortent", "exhorto exhortas exhorta exhortamos exhortáis exhortan"),
    "hope": ("espère espères espère espérons espérez espèrent", "espero esperas espera esperamos esperáis esperan"),
    "follow": ("suis suis suit suivons suivez suivent", "sigo sigues sigue seguimos seguís siguen"),
    "desire": ("désire désires désire désirons désirez désirent", "deseo deseas desea deseamos deseáis desean"),
    "command": ("ordonne ordonnes ordonne ordonnons ordonnez ordonnent", "ordeno ordenas ordena ordenamos ordenáis ordenan"),
    "send": ("envoie envoies envoie envoyons envoyez envoient", "envío envías envía enviamos enviáis envían"),
    "pray": ("prie pries prie prions priez prient", "oro oras ora oramos oráis oran"),
    "enter": ("entre entres entre entrons entrez entrent", "entro entras entra entramos entráis entran"),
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
SUBJUNCTIVE = {
    "be": ("sois sois soit soyons soyez soient", "sea seas sea seamos seáis sean"),
    "come": ("vienne viennes vienne venions veniez viennent", "venga vengas venga vengamos vengáis vengan"),
    "say": ("dise dises dise disions disiez disent", "diga digas diga digamos digáis digan"),
    "have": ("aie aies ait ayons ayez aient", "tenga tengas tenga tengamos tengáis tengan"),
    "become": ("devienne deviennes devienne devenions deveniez deviennent", "llegue llegues llegue lleguemos lleguéis lleguen"),
    "see": ("voie voies voie voyions voyiez voient", "vea veas vea veamos veáis vean"),
    "eat": ("mange manges mange mangions mangiez mangent", "coma comas coma comamos comáis coman"),
    "do": ("fasse fasses fasse fassions fassiez fassent", "haga hagas haga hagamos hagáis hagan"),
    "receive": ("reçoive reçoives reçoive recevions receviez reçoivent", "reciba recibas reciba recibamos recibáis reciban"),
    "happen": ("arrive arrives arrive arrivions arriviez arrivent", "suceda sucedas suceda sucedamos sucedáis sucedan"),
    "know": ("sache saches sache sachions sachiez sachent", "sepa sepas sepa sepamos sepáis sepan"),
    "believe": ("croie croies croie croyions croyiez croient", "crea creas crea creamos creáis crean"),
    "fall": ("tombe tombes tombe tombions tombiez tombent", "caiga caigas caiga caigamos caigáis caigan"),
    "love": ("aime aimes aime aimions aimiez aiment", "ame ames ame amemos améis amen"),
    "give": ("donne donnes donne donnions donniez donnent", "dé des dé demos deis den"),
    "enter": ("entre entres entre entrions entriez entrent", "entre entres entre entremos entréis entren"),
    "drink": ("boive boives boive buvions buviez boivent", "beba bebas beba bebamos bebáis beban"),
    "walk": ("marche marches marche marchions marchiez marchent", "camine camines camine caminemos caminéis caminen"),
    "kill": ("tue tues tue tuions tuiez tuent", "mate mates mate matemos matéis maten"),
    "hear": ("entende entendes entende entendions entendiez entendent", "oiga oigas oiga oigamos oigáis oigan"),
    "live": ("vive vives vive vivions viviez vivent", "viva vivas viva vivamos viváis vivan"),
    "understand": ("comprenne comprennes comprenne comprenions compreniez comprennent", "comprenda comprendas comprenda comprendamos comprendáis comprendan"),
    "place": ("place places place placions placiez placent", "coloque coloques coloque coloquemos coloquéis coloquen"),
    "destroy": ("détruise détruises détruise détruisions détruisiez détruisent", "destruya destruyas destruya destruyamos destruyáis destruyan"),
    "keep": ("garde gardes garde gardions gardiez gardent", "guarde guardes guarde guardemos guardéis guarden"),
    "speak": ("parle parles parle parlions parliez parlent", "hable hables hable hablemos habléis hablen"),
    "take": ("prenne prennes prenne prenions preniez prennent", "tome tomes tome tomemos toméis tomen"),
    "send": ("envoie envoies envoie envoyions envoyiez envoient", "envíe envíes envíe enviemos enviéis envíen"),
}


THIRD_PERSON = {
    re.sub(r"^\w+", lambda m: m[0] + ("es" if m[0].endswith(("o", "ch", "s")) else "s"), base): BASE[base]
    for base in PRESENT if not base.startswith("be ") and base != "have"
}
THIRD_PERSON["has"] = BASE["have"]

DIRECT_OBJECTS = {
    "accept", "baptize", "betray", "cast out", "comfort", "crucify", "crush", "deceive",
    "deliver up", "deny", "despise", "dispossess", "exalt", "greet", "honor", "invite", "kiss", "lose",
    "mock", "name", "oppress", "cleanse", "question", "rebuke", "release", "rescue", "slaughter", "spare",
    "stone", "strengthen", "subdue", "take captive", "tempt", "visit", "worship",    "put", "give", "make", "do", "send", "bring", "take", "kill", "eat", "strike",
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
    if tense in ("present", "subjunctive"):
        table = SUBJUNCTIVE if tense == "subjunctive" else PRESENT
        fr, es = (forms.split()[person] for forms in table[verb.base])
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


IMPERATIVES = {
    "abide": (("demeure", "permanece"), ("demeurez", "permaneced")),
    "allow": (("permets", "permite"), ("permettez", "permitid")),
    "arise": (("lève-toi", "levántate"), ("levez-vous", "levantaos")),
    "ascribe": (("attribue", "atribuye"), ("attribuez", "atribuid")),
    "ask": (("demande", "pide"), ("demandez", "pedid")),
    "awake": (("réveille-toi", "despierta"), ("réveillez-vous", "despertad")),
    "be": (("sois", "sé"), ("soyez", "sed")),
    "be strong": (("sois fort", "sé fuerte"), ("soyez forts", "sed fuertes")),
    "believe": (("crois", "cree"), ("croyez", "creed")),
    "beware": (("prends garde", "ten cuidado"), ("prenez garde", "tened cuidado")),
    "bless": (("bénis", "bendice"), ("bénissez", "bendecid")),
    "bring": (("apporte", "trae"), ("apportez", "traed")),
    "bring near": (("approche", "acerca"), ("approchez", "acercad")),
    "bring out": (("fais sortir", "saca"), ("faites sortir", "sacad")),
    "call": (("appelle", "llama"), ("appelez", "llamad")),
    "cease": (("cesse", "cesa"), ("cessez", "cesad")),
    "come": (("viens", "ven"), ("venez", "venid")),
    "come up": (("monte", "sube"), ("montez", "subid")),
    "command": (("ordonne", "ordena"), ("ordonnez", "ordenad")),
    "consecrate": (("consacre", "consagra"), ("consacrez", "consagrad")),
    "consider": (("considère", "considera"), ("considérez", "considerad")),
    "crucify": (("crucifie", "crucifica"), ("crucifiez", "crucificad")),
    "cry out": (("crie", "grita"), ("criez", "gritad")),
    "declare": (("déclare", "declara"), ("déclarez", "declarad")),
    "depart": (("pars", "vete"), ("partez", "idos")),
    "draw near": (("approche-toi", "acércate"), ("approchez-vous", "acercaos")),
    "drink": (("bois", "bebe"), ("buvez", "bebed")),
    "dwell": (("habite", "habita"), ("habitez", "habitad")),
    "eat": (("mange", "come"), ("mangez", "comed")),
    "enter": (("entre", "entra"), ("entrez", "entrad")),
    "fear": (("crains", "teme"), ("craignez", "temed")),
    "fill": (("remplis", "llena"), ("remplissez", "llenad")),
    "flee": (("fuis", "huye"), ("fuyez", "huid")),
    "follow": (("suis", "sigue"), ("suivez", "seguid")),
    "forgive": (("pardonne", "perdona"), ("pardonnez", "perdonad")),
    "gather": (("rassemble", "reúne"), ("rassemblez", "reunid")),
    "give": (("donne", "da"), ("donnez", "dad")),
    "give ear": (("prête l’oreille", "presta oído"), ("prêtez l’oreille", "prestad oído")),
    "give thanks": (("rends grâce", "da gracias"), ("rendez grâce", "dad gracias")),
    "go": (("va", "ve"), ("allez", "id")),
    "go down": (("descends", "baja"), ("descendez", "bajad")),
    "go out": (("sors", "sal"), ("sortez", "salid")),
    "greet": (("salue", "saluda"), ("saluez", "saludad")),
    "have mercy on": (("aie pitié de", "ten misericordia de"), ("ayez pitié de", "tened misericordia de")),
    "hear": (("écoute", "oye"), ("écoutez", "oíd")),
    "help": (("aide", "ayuda"), ("aidez", "ayudad")),
    "honor": (("honore", "honra"), ("honorez", "honrad")),
    "hurry": (("hâte-toi", "date prisa"), ("hâtez-vous", "daos prisa")),
    "incline": (("incline", "inclina"), ("inclinez", "inclinad")),
    "judge": (("juge", "juzga"), ("jugez", "juzgad")),
    "keep": (("garde", "guarda"), ("gardez", "guardad")),
    "know": (("sache", "sabe"), ("sachez", "sabed")),
    "leave": (("laisse", "deja"), ("laissez", "dejad")),
    "let go": (("relâche", "suelta"), ("relâchez", "soltad")),
    "lift up": (("lève", "alza"), ("levez", "alzad")),
    "listen": (("écoute", "escucha"), ("écoutez", "escuchad")),
    "listen to": (("écoute", "escucha"), ("écoutez", "escuchad")),
    "live": (("vis", "vive"), ("vivez", "vivid")),
    "look": (("regarde", "mira"), ("regardez", "mirad")),
    "love": (("aime", "ama"), ("aimez", "amad")),
    "make": (("fais", "haz"), ("faites", "haced")),
    "open": (("ouvre", "abre"), ("ouvrez", "abrid")),
    "pass over": (("traverse", "cruza"), ("traversez", "cruzad")),
    "pay attention": (("sois attentif", "presta atención"), ("soyez attentifs", "prestad atención")),
    "perform": (("accomplis", "realiza"), ("accomplissez", "realizad")),
    "pray": (("prie", "ora"), ("priez", "orad")),
    "prepare": (("prépare", "prepara"), ("préparez", "preparad")),
    "proclaim": (("proclame", "proclama"), ("proclamez", "proclamad")),
    "prophesy": (("prophétise", "profetiza"), ("prophétisez", "profetizad")),
    "put": (("mets", "pon"), ("mettez", "poned")),
    "receive": (("reçois", "recibe"), ("recevez", "recibid")),
    "rejoice": (("réjouis-toi", "alégrate"), ("réjouissez-vous", "alegraos")),
    "remain": (("reste", "permanece"), ("restez", "permaneced")),
    "remember": (("souviens-toi", "recuerda"), ("souvenez-vous", "recordad")),
    "remove": (("enlève", "quita"), ("enlevez", "quitad")),
    "repent": (("repens-toi", "arrepiéntete"), ("repentez-vous", "arrepentíos")),
    "rise up": (("lève-toi", "levántate"), ("levez-vous", "levantaos")),
    "save": (("sauve", "salva"), ("sauvez", "salvad")),
    "say": (("dis", "di"), ("dites", "decid")),
    "see": (("vois", "mira"), ("voyez", "mirad")),
    "seek": (("cherche", "busca"), ("cherchez", "buscad")),
    "send": (("envoie", "envía"), ("envoyez", "enviad")),
    "serve": (("sers", "sirve"), ("servez", "servid")),
    "set": (("mets", "pon"), ("mettez", "poned")),
    "shout for joy": (("pousse un cri de joie", "grita de alegría"), ("poussez des cris de joie", "gritad de alegría")),
    "show": (("montre", "muestra"), ("montrez", "mostrad")),
    "sing": (("chante", "canta"), ("chantez", "cantad")),
    "sing praises": (("chante des louanges", "canta alabanzas"), ("chantez des louanges", "cantad alabanzas")),
    "sit": (("assieds-toi", "siéntate"), ("asseyez-vous", "sentaos")),
    "speak": (("parle", "habla"), ("parlez", "hablad")),
    "stand": (("tiens-toi debout", "ponte en pie"), ("tenez-vous debout", "poneos en pie")),
    "stretch out": (("étends", "extiende"), ("étendez", "extended")),
    "summon": (("convoque", "convoca"), ("convoquez", "convocad")),
    "take": (("prends", "toma"), ("prenez", "tomad")),
    "take courage": (("prends courage", "cobra ánimo"), ("prenez courage", "cobrad ánimo")),
    "take heed": (("prends garde", "ten cuidado"), ("prenez garde", "tened cuidado")),
    "tell": (("dis", "di"), ("dites", "decid")),
    "trust": (("aie confiance", "confía"), ("ayez confiance", "confiad")),
    "turn back": (("reviens", "vuelve"), ("revenez", "volved")),
    "wail": (("lamente-toi", "laméntate"), ("lamentez-vous", "lamentaos")),
    "wait": (("attends", "espera"), ("attendez", "esperad")),
    "walk": (("marche", "camina"), ("marchez", "caminad")),
    "watch": (("veille", "vela"), ("veillez", "velad")),
    "weep": (("pleure", "llora"), ("pleurez", "llorad")),
    "write": (("écris", "escribe"), ("écrivez", "escribid")),
}


def bare_verb(morph, sense):
    aux, _, root = sense.partition(" ")
    if match := re.fullmatch(r"V-2?([PRAIF])[ADNM]I-([123])([SP])", morph):
        tense, person, number = match.groups()
        index = int(person) - 1 + (3 if number == "P" else 0)
        if tense in ("P", "R"):
            verb = THIRD_PERSON.get(sense) if index == 2 else BASE.get(sense)
            if verb and verb.base in PRESENT:
                return conjugate(verb, index, "", "present", False)
        if tense == "A" and sense in PAST:
            return conjugate(PAST[sense], index, "", "past", False)
        if tense == "I" and sense in PAST:
            return conjugate(PAST[sense], index, "", "imperfect", False)
        if tense == "F" and aux in ("will", "shall") and root in BASE:
            return conjugate(BASE[root], index, "", aux, False)
        if tense in ("R", "A") and aux in ("has", "have") and root in PARTICIPLE:
            return conjugate(PARTICIPLE[root], index, "", aux, False)
    elif match := re.fullmatch(r"[HA](?:C/)?V.r[mfc]([sp])[ac]", morph):
        if aux in ("is", "am", "was") and match[1] == "s":
            index = 0 if aux == "am" else 2
        elif aux in ("are", "were") and match[1] == "p":
            index = 5
        else:
            return
    else:
        return
    if aux in ("was", "were") and root in PROGRESSIVE:
        return conjugate(PROGRESSIVE[root], index, "", "imperfect", False)
    if aux in ("is", "are", "am") and root in PROGRESSIVE and PROGRESSIVE[root].base in PRESENT:
        return conjugate(PROGRESSIVE[root], index, "", "present", False)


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
    if form := re.fullmatch(r"V-2?[AP][ADNM]S-([123])([SP])", morph):
        clause = re.fullmatch(r"(?:(i|you|he|she|it|we|they) )?may (.+)", sense)
        if clause and clause[2] in SUBJUNCTIVE:
            if clause[1]:
                if not (person := subject_form(morph, clause[1])):
                    return
            else:
                person = int(form[1]) - 1 + (3 if form[2] == "P" else 0), ""
            return conjugate(BASE[clause[2]], *person, "subjunctive", False)
    if sense.startswith("to ") and (v := BASE.get(sense[3:])):
        return v.fr.lstrip("+"), v.es
    if sense.startswith("to ") and (suffix := re.search(r"V.c/Sp([123])[mfc]([sp])$", morph)):
        stem, _, target = sense[3:].rpartition(" ")
        targets = {
            "1s": ("me",), "1p": ("us",), "2s": ("you",), "2p": ("you",),
            "3s": ("it", "him", "her"), "3p": ("them",),
        }
        if target not in targets[suffix[1] + suffix[2]]:
            return
        if stem == "take possession of" and target == "it":
            return "en prendre possession", "tomar posesión de ello"
        if stem in DIRECT_OBJECTS and (v := BASE.get(stem)) and (obj := object_pronouns(morph, v, target)):
            fr, es = obj
            if target == "it" and morph.endswith("/Sp3fs"):
                fr, es = "la", "la"
            if fr in ("le", "la", "me", "te") and v.fr[0] in "aeiouéêâîh":
                fr = fr[0] + "’"
            else:
                fr += " "
            infinitive, sep, rest = v.es.partition(" ")
            return fr + v.fr, infinitive + es + sep + rest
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
    if form := re.fullmatch(r"V-2?[PAR]PP-[NAVGD]([SP])([MFN])", morph):
        root = sense.removeprefix("having been ").removeprefix("being ")
        v = PARTICIPLE.get("said" if root == "spoken" else root)
        if v and not v.fr.startswith("+") and " " not in v.fr and " " not in v.es and v.base != "be":
            feminine, plural = form[2] == "F", form[1] == "P"
            fr = participle(v.fr_participle, feminine, plural)
            es = v.es_participle[:-1] + ("a" if feminine else "o") + ("s" if plural else "")
            if sense.startswith("having been "):
                return "ayant été " + fr, "habiendo sido " + es
            if sense.startswith("being "):
                return "étant " + fr, "siendo " + es
            return fr, es
    if imperative := re.fullmatch(r"(?:V-2?[AP][ADNM]M-2|[HA](?:C/)?V.v2[mfc])([SsPp])", morph):
        if forms := IMPERATIVES.get(sense.removeprefix("do ")):
            return forms[imperative[1].lower() == "p"]
    if clause := CLAUSE.fullmatch(sense):
        subject, tense, negative, root = clause.groups()
        if tense == "will be" and "be " + root in BASE:
            root = "be " + root
            forms = BASE
            tense = "will"
        elif tense in ("was", "were") and root in ("willing", "angry", "ashamed"):
            root = "be " + root
            forms = BASE
            tense = "past"
        elif tense in ("am", "is", "are", "was", "were") and root in ("afraid", "able"):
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
            if root == "was" or (root == "had" and morph.startswith("V-I")):
                tense = "imperfect"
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
    else:
        return bare_verb(morph, sense)
