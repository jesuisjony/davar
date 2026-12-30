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
    "proveer": ("proveí", "proveíste", "proveyó", "proveímos", "proveísteis", "proveyeron"),
    "gruñir": ("gruñí", "gruñiste", "gruñó", "gruñimos", "gruñisteis", "gruñeron"),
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
    "imponer": "impus", "contener": "contuv", "sostener": "sostuv", "reducir": "reduj", "conducir": "conduj",
    "retener": "retuv", "producir": "produj", "traducir": "traduj", "querer": "quis", "andar": "anduv",
    "disponer": "dispus", "detener": "detuv", "abstener": "abstuv", "obtener": "obtuv",
    "tener": "tuv", "poner": "pus", "venir": "vin", "decir": "dij", "traer": "traj",
    "bendecir": "bendij", "maldecir": "maldij", "poder": "pud", "mantener": "mantuv", "introducir": "introduj",
}
THIRD_PERSON_STEMS = {
    "corregir": "corrig", "herir": "hir", "consentir": "consint", "rendir": "rind", "pervertir": "pervirt",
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


def infinitives(v):
    fr = v.fr.lstrip("+").removeprefix("se ").removeprefix("s’").split()[0]
    return fr, v.es.split()[0].removesuffix("se")


def lexical_forms(table):
    fr, es = {}, {}
    for base, (french, spanish) in table.items():
        f, e = infinitives(BASE[base])
        fr[f], es[e] = french, spanish
    return fr, es


PRESENT_FR, PRESENT_ES = lexical_forms(PRESENT)
PRESENT_FR.update({
    "être": "suis es est sommes êtes sont",
    "asseoir": "assieds assieds assied asseyons asseyez asseyent",
    "mourir": "meurs meurs meurt mourons mourez meurent",
    "courir": "cours cours court courons courez courent",
    "revenir": "reviens reviens revient revenons revenez reviennent",
    "devenir": "deviens deviens devient devenons devenez deviennent",
    "mettre": "mets mets met mettons mettez mettent",
    "poursuivre": "poursuis poursuis poursuit poursuivons poursuivez poursuivent",
    "détruire": "détruis détruis détruit détruisons détruisez détruisent",
    "fuir": "fuis fuis fuit fuyons fuyez fuient",
    "vouloir": "veux veux veut voulons voulez veulent",
    "souvenir": "souviens souviens souvient souvenons souvenez souviennent",
    "attendre": "attends attends attend attendons attendez attendent",
    "répondre": "réponds réponds répond répondons répondez répondent",
    "perdre": "perds perds perd perdons perdez perdent",
    "rendre": "rends rends rend rendons rendez rendent",
    "lire": "lis lis lit lisons lisez lisent",
    "connaître": "connais connais connaît connaissons connaissez connaissent",
    "reconnaître": "reconnais reconnais reconnaît reconnaissons reconnaissez reconnaissent",
    "vaincre": "vaincs vaincs vainc vainquons vainquez vainquent",
    "combattre": "combats combats combat combattons combattez combattent",
    "conduire": "conduis conduis conduit conduisons conduisez conduisent",
    "apparaître": "apparais apparais apparaît apparaissons apparaissez apparaissent",
    "dormir": "dors dors dort dormons dormez dorment",
    "partir": "pars pars part partons partez partent",
})
PRESENT_ES.update({
    "ser": "soy eres es somos sois son",
    "confiar": "confío confías confía confiamos confiáis confían",
    "caer": "caigo caes cae caemos caéis caen",
    "poner": "pongo pones pone ponemos ponéis ponen",
    "huir": "huyo huyes huye huimos huis huyen",
    "construir": "construyo construyes construye construimos construís construyen",
    "destruir": "destruyo destruyes destruye destruimos destruís destruyen",
    "querer": "quiero quieres quiere queremos queréis quieren",
    "reunir": "reúno reúnes reúne reunimos reunís reúnen",
    "producir": "produzco produces produce producimos producís producen",
    "bendecir": "bendigo bendices bendice bendecimos bendecís bendicen",
    "maldecir": "maldigo maldices maldice maldecimos maldecís maldicen",
    "perseguir": "persigo persigues persigue perseguimos perseguís persiguen",
    "escoger": "escojo escoges escoge escogemos escogéis escogen",
    "actuar": "actúo actúas actúa actuamos actuáis actúan",
    "guiar": "guío guías guía guiamos guiáis guían",
})
CHANGING_FR = {
    "emmener": "emmèn", "interpréter": "interprèt", "lécher": "lèch", "persécuter": "persécut",
    "prospérer": "prospèr", "précéder": "précèd", "prélever": "prélèv", "pénétrer": "pénètr",
    "acheter": "achèt", "achever": "achèv", "lever": "lèv", "élever": "élèv", "enlever": "enlèv",
    "racheter": "rachèt", "semer": "sèm", "peser": "pès", "ramener": "ramèn", "amener": "amèn",
    "dessécher": "dessèch", "projeter": "projett", "rejeter": "rejett", "jeter": "jett", "considérer": "considèr",
    "régner": "règn", "révéler": "révèl", "répéter": "répèt", "posséder": "possèd",
    "déposséder": "dépossèd", "assiéger": "assièg", "libérer": "libèr", "pécher": "pèch",
}
CHANGING_ES = {
    "aprobar": "aprueb", "cegar": "cieg", "defender": "defiend", "demostrar": "demuestr",
    "descender": "desciend", "discernir": "disciern", "envolver": "envuelv", "errar": "yerr",
    "jugar": "jueg", "pervertir": "perviert", "recomendar": "recomiend", "recostar": "recuest",
    "regar": "rieg", "rendir": "rind", "rodar": "rued", "tronar": "truen", "verter": "viert",
    "volar": "vuel", "volcar": "vuelc",
    "degollar": "degüell", "gemir": "gim", "sentar": "sient", "morir": "muer", "volver": "vuelv", "pensar": "piens", "gobernar": "gobiern",
    "acordar": "acuerd", "acostar": "acuest", "advertir": "adviert", "atravesar": "atravies",
    "cerrar": "cierr", "comenzar": "comienz", "confesar": "confies", "consolar": "consuel",
    "contar": "cuent", "despertar": "despiert", "dormir": "duerm", "encender": "enciend",
    "encerrar": "encierr", "enterrar": "entierr", "extender": "extiend", "mostrar": "muestr",
    "negar": "nieg", "perder": "pierd", "probar": "prueb", "quebrar": "quiebr", "sembrar": "siembr",
    "soltar": "suelt", "soñar": "sueñ", "temblar": "tiembl", "tentar": "tient", "tropezar": "tropiez",
    "avergonzar": "avergüenz", "pedir": "pid", "vestir": "vist", "medir": "mid", "repetir": "repit",
    "despedir": "despid", "arrepentir": "arrepient", "herir": "hier", "hervir": "hierv",
}


def present_forms(v):
    f, e = infinitives(v)
    fr, es = PRESENT_FR.get(f), PRESENT_ES.get(e)
    if not fr:
        if (f.endswith("er") and not f.endswith(("yer", "eler", "eter")) or f in CHANGING_FR
                or f in {"ouvrir", "couvrir", "offrir", "souffrir", "découvrir", "recouvrir"}):
            stem = CHANGING_FR.get(f, f[:-2])
            nous = f[:-2] + "ons" if not f.endswith(("ger", "cer")) else f[:-3] + ("geons" if f.endswith("ger") else "çons")
            fr = f"{stem}e {stem}es {stem}e {nous} {f[:-2]}ez {stem}ent"
        elif f.endswith("ir") and v.fr_imperfect == f[:-2] + "iss":
            fr = " ".join(f[:-2] + suffix for suffix in ("is", "is", "it", "issons", "issez", "issent"))
        else:
            return
    if not es:
        if e in {"ejercer", "pudrir", "resplandecer", "vencer", "tejer"}:
            return
        if e.endswith(("ecer", "ocer")):
            stem = e[:-2]
            es = f"{stem[:-1]}zco {stem}es {stem}e {stem}emos {stem}éis {stem}en"
        elif e.endswith(("ar", "er", "ir")) and not e.endswith(("uir", "cir", "ger", "gir", "tener", "poner", "venir", "traer", "iar", "uar")):
            stem = CHANGING_ES.get(e, e[:-2])
            ending = "a" if e.endswith("ar") else "e"
            vosotros = {"ar": "áis", "er": "éis", "ir": "ís"}[e[-2:]]
            es = f"{stem}o {stem}{ending}s {stem}{ending} {e[:-1]}mos {e[:-2]}{vosotros} {stem}{ending}n"
        else:
            return
    return fr, es


for verb in verbs:
    if verb.base not in PRESENT and verb.base not in PAST and (forms := present_forms(verb)):
        PRESENT[verb.base] = forms


SUBJUNCTIVE_FR, SUBJUNCTIVE_ES = lexical_forms(SUBJUNCTIVE)
SUBJUNCTIVE_FR.update({
    "aller": "aille ailles aille allions alliez aillent",
    "pouvoir": "puisse puisses puisse puissions puissiez puissent",
    "vouloir": "veuille veuilles veuille voulions vouliez veuillent",
})
SUBJUNCTIVE_ES.update({
    "ir": "vaya vayas vaya vayamos vayáis vayan",
    "volver": "vuelva vuelvas vuelva volvamos volváis vuelvan",
    "morir": "muera mueras muera muramos muráis mueran",
    "buscar": "busque busques busque busquemos busquéis busquen",
    "salir": "salga salgas salga salgamos salgáis salgan",
    "perseguir": "persiga persigas persiga persigamos persigáis persigan",
})


def subjunctive_forms(v):
    f, e = infinitives(v)
    fr, es = SUBJUNCTIVE_FR.get(f), SUBJUNCTIVE_ES.get(e)
    french, spanish = PRESENT[v.base]
    if not fr:
        they = french.split()[5]
        if not they.endswith("ent"):
            return
        stem = they[:-3]
        fr = f"{stem}e {stem}es {stem}e {v.fr_imperfect}ions {v.fr_imperfect}iez {they}"
    if not es:
        yo = spanish.split()[0]
        if not yo.endswith("o") or e.endswith(("iar", "uar", "ger", "gir", "guir", "uir")):
            return
        if e in {"reunir", "seguir"} or (e.endswith("ir") and e in CHANGING_ES):
            return
        stem, nosotros = yo[:-1], e[:-2] if e in CHANGING_ES else yo[:-1]
        ending, accented = ("e", "é") if e.endswith("ar") else ("a", "á")
        if e.endswith(("car", "gar", "zar")):
            last = {"c": "qu", "g": "gu", "z": "c"}[e[-3]]
            stem, nosotros = stem[:-1] + last, nosotros[:-1] + last
        es = f"{stem}{ending} {stem}{ending}s {stem}{ending} {nosotros}{ending}mos {nosotros}{accented}is {stem}{ending}n"
    return fr, es


for base in PRESENT:
    if base not in SUBJUNCTIVE and (forms := subjunctive_forms(BASE[base])):
        SUBJUNCTIVE[base] = forms

def third_person(word):
    if re.search(r"[^aeiou]y$", word):
        return word[:-1] + "ies"
    return word + ("es" if word.endswith(("o", "ch", "s", "sh", "x")) else "s")


THIRD_PERSON = {
    re.sub(r"^\w+", lambda m: third_person(m[0]), base): BASE[base]
    for base in PRESENT if not base.startswith("be ") and base != "have"
}
THIRD_PERSON["has"] = BASE["have"]
THIRD_PERSON["is"] = BASE["be"]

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


OBJECT_COMMANDS = {
    "deliver me": ("délivre-moi", "líbrame"),
    "show favor to me": ("fais-moi grâce", "ten piedad de mí"),
    "answer me": ("réponds-moi", "respóndeme"),
    "save me": ("sauve-moi", "sálvame"),
    "teach me": ("enseigne-moi", "enséñame"),
    "preserve alive me": ("garde-moi en vie", "consérvame con vida"),
    "give understanding me": ("donne-moi l’intelligence", "dame entendimiento"),
    "make known to me": ("fais-moi connaître", "dame a conocer"),
    "vindicate me": ("rends-moi justice", "hazme justicia"),
    "remember me": ("souviens-toi de moi", "acuérdate de mí"),
    "keep me": ("garde-moi", "guárdame"),
    "bless me": ("bénis-moi", "bendíceme"),
    "kill me": ("tue-moi", "mátame"),
    "hear me": ("écoute-moi", "óyeme"),
    "listen to me": ("écoute-moi", "escúchame"),
    "help me": ("aide-moi", "ayúdame"),
    "lead me": ("conduis-moi", "guíame"),
    "heal me": ("guéris-moi", "sáname"),
    "give me": ("donne-moi", "dame"),
    "let go me": ("laisse-moi partir", "déjame ir"),
    "send me": ("envoie-moi", "envíame"),
    "hide me": ("cache-moi", "escóndeme"),
    "forgive me": ("pardonne-moi", "perdóname"),
    "tell me": ("dis-moi", "dime"),
    "show me": ("montre-moi", "muéstrame"),
    "guard me": ("protège-moi", "protégeme"),
    "comfort me": ("console-moi", "consuélame"),
}


GERUNDS = {
    "proveer": "proveyendo", "gruñir": "gruñendo", "ser": "siendo", "ir": "yendo", "venir": "viniendo", "decir": "diciendo",
    "bendecir": "bendiciendo", "maldecir": "maldiciendo", "poder": "pudiendo",
    "leer": "leyendo", "caer": "cayendo", "oír": "oyendo", "creer": "creyendo",
    "poseer": "poseyendo", "desposeer": "desposeyendo", "reír": "riendo",
    "ceñir": "ciñendo", "ver": "viendo", "traer": "trayendo",
}
FRENCH_GERUNDS = {"avoir": "ayant", "être": "étant", "savoir": "sachant"}
ABSOLUTES = {
    "certainly": ("certainement", "ciertamente"),
    "certainly if": ("si vraiment", "si de verdad"),
    "really": ("vraiment", "de verdad"),
    "surely": ("assurément", "sin duda"),
    "completely": ("complètement", "completamente"),
    "utterly": ("entièrement", "totalmente"),
    "continually": ("continuellement", "continuamente"),
    "continuously": ("sans cesse", "sin cesar"),
    "carefully": ("avec soin", "con cuidado"),
    "quickly": ("rapidement", "rápidamente"),
    "thoroughly": ("à fond", "a fondo"),
    "greatly": ("grandement", "en gran manera"),
}


def simultaneous(v):
    french = v.fr.lstrip("+")
    f, _, ft = french.removeprefix("se ").removeprefix("s’").partition(" ")
    e, _, et = v.es.partition(" ")
    if e.endswith("se"):
        return
    fr = FRENCH_GERUNDS.get(f) or imperfect_fr(v.fr_imperfect, "ant")
    if e in GERUNDS:
        es = GERUNDS[e]
    elif e.endswith("ar"):
        es = e[:-2] + "ando"
    elif e.endswith("uir") and not e.endswith("guir"):
        es = e[:-2] + "yendo"
    else:
        es = THIRD_PERSON_STEMS.get(e, e[:-2]) + "iendo"
    return (fr + " " + ft).strip(), (es + " " + et).strip()


def participial_phrase(morph, sense):
    greek = re.fullmatch(r"V-2?[PAR][ADNM]P-[NAVGD]([SP])([MFN])", morph)
    hebrew = re.search(r"V.r([mfc])([sp])[ac]$", morph)
    if not greek and not hebrew:
        return
    plural = greek[1] == "P" if greek else hebrew[2] == "p"
    index = 5 if plural else 2
    if sense in PROGRESSIVE:
        return simultaneous(PROGRESSIVE[sense])
    if phrase := re.fullmatch(r"(when |already |still )?(is|are|was|were) (.+)", sense):
        prefix, aux, root = phrase.groups()
        v = PROGRESSIVE.get(root)
        if not v or (aux in {"are", "were"}) != plural:
            return
        if aux in {"is", "are"} and v.base not in PRESENT:
            return
        tense = "imperfect" if aux in {"was", "were"} else "present"
        fr, es = conjugate(v, index, "", tense, False)
        pf, pe = {None: ("", ""), "when ": ("quand ", "cuando "), "already ": ("déjà ", "ya "), "still ": ("encore ", "aún ")}[prefix]
        return pf + fr, pe + es
    if not hebrew:
        return
    if phrase := re.fullmatch(r"(one who|the one who|those who|who|which) (.+)", sense):
        prefix, root = phrase.groups()
        if prefix in {"one who", "the one who", "those who"} and (prefix == "those who") != plural:
            return
        v = (BASE if plural else THIRD_PERSON).get(root)
        if not v or v.base not in PRESENT:
            return
        fr, es = conjugate(v, index, "", "present", False)
        if prefix in {"which", "who"}:
            return "qui " + fr, "que " + es
        if plural:
            return ("celles qui " if hebrew[1] == "f" else "ceux qui ") + fr, ("las que " if hebrew[1] == "f" else "los que ") + es
        return ("celle qui " if hebrew[1] == "f" else "celui qui ") + fr, ("la que " if hebrew[1] == "f" else "el que ") + es


def passive_phrase(morph, sense):
    match = re.fullmatch(r"V-2?[PRAIF]P[IS]-([123])([SP])", morph)
    infinitive = re.fullmatch(r"V-2?[PA]PN", morph)
    hebrew = re.search(r"V.s([mfc])([sp])[ac]$", morph)
    if not (match or infinitive or hebrew):
        return
    clause = re.fullmatch(r"(to be|may be|is|are|was|were|shall be|will be|has been|have been|is being|are being) (.+)", sense)
    if not clause:
        return
    aux, root = clause.groups()
    v = PARTICIPLE.get(root)
    if not v or v.fr.startswith("+") or " " in v.fr or " " in v.es or v.base == "be":
        return
    if infinitive:
        if aux == "to be":
            return "être " + v.fr_participle, "ser " + v.es_participle
        return
    if match and match[1] != "3":
        return
    plural = match[2] == "P" if match else hebrew[2] == "p"
    if aux in {"is", "was", "has been", "is being"} and plural:
        return
    if aux in {"are", "were", "have been", "are being"} and not plural:
        return
    feminine = bool(hebrew and hebrew[1] == "f")
    part = participle(v.fr_participle, feminine, plural)
    es = v.es_participle[:-1] + ("a" if feminine else "o") + ("s" if plural else "")
    if aux in {"is", "are", "is being", "are being"}:
        return ("sont " if plural else "est ") + part, ("son " if plural else "es ") + es
    if aux in {"was", "were"}:
        return ("furent " if plural else "fut ") + part, ("fueron " if plural else "fue ") + es
    if aux in {"has been", "have been"}:
        return ("ont été " if plural else "a été ") + part, ("han sido " if plural else "ha sido ") + es
    if aux in {"shall be", "will be"}:
        return ("seront " if plural else "sera ") + part, ("serán " if plural else "será ") + es
    if aux == "may be":
        return ("soient " if plural else "soit ") + part, ("sean " if plural else "sea ") + es


def volitive(morph, sense):
    if not re.search(r"V.[ijh][123][mfc][sp]$|V-2?[PA][ADNM]S-[123][SP]$", morph):
        return
    purpose = sense.startswith("so ")
    sense = sense.removeprefix("so ")
    if clause := re.fullmatch(r"let (me|him|her|us|it|them) (.+)", sense):
        subject = {"me": "i", "him": "he", "her": "she", "us": "we", "it": "it", "them": "they"}[clause[1]]
        root = clause[2]
    elif clause := re.fullmatch(r"may (i|you|he|she|it|we|they) (.+)", sense):
        subject, root = clause.groups()
    elif clause := re.fullmatch(r"(i|you|he|she|it|we|they) may (.+)", sense):
        subject, root = clause.groups()
    else:
        return
    if root not in SUBJUNCTIVE or not (person := subject_form(morph, subject)):
        return
    fr, es = conjugate(BASE[root], *person, "subjunctive", False)
    if purpose and not sense.startswith("let "):
        return ("afin qu’" if fr.startswith(("il", "elle")) else "afin que ") + fr, "para que " + es
    if sense.startswith(("let ", "may ")):
        if subject == "we" and sense.startswith("let ") and root in {"go", "come", "rise", "go up", "speak", "do", "see", "eat"}:
            return {
                "go": ("allons", "vayamos"), "come": ("venons", "vengamos"),
                "rise": ("levons-nous", "levantémonos"), "go up": ("montons", "subamos"),
                "speak": ("parlons", "hablemos"), "do": ("faisons", "hagamos"),
                "see": ("voyons", "veamos"), "eat": ("mangeons", "comamos"),
            }[root]
        return ("qu’" if fr.startswith(("il", "elle")) else "que ") + fr, "que " + es
    return fr, es


def question(morph, sense):
    clause = re.fullmatch(r"(will|shall|do|does|did) (i|you|he|she|it|we|they) (.+)", sense)
    if not clause or not re.search(r"V.[piwqh][123][mfc][sp]$|V-2?[APFRI][ADNM][IS]-[123][SP]$", morph):
        return
    aux, subject, root = clause.groups()
    if root not in BASE or not (person := subject_form(morph, subject)):
        return
    if aux in {"do", "does"} and root not in PRESENT:
        return
    if aux in {"do", "does"} and (aux == "does") != (person[0] == 2):
        return
    tense = "present" if aux in {"do", "does"} else aux
    if tense == "present" and subject == "i":
        return
    fr, es = conjugate(BASE[root], person[0], "", tense, False)
    first, space, tail = fr.partition(" ")
    if first in {"se", "me", "te", "vous", "nous"}:
        return
    link = "-t-" if person[0] == 2 and not first.endswith(("d", "t")) else "-"
    return first + link + person[1] + space + tail, es


def imminent(morph, sense):
    clause = re.fullmatch(r"(am|is|are) about to (.+)", sense)
    form = re.search(r"V.r[mfc]([sp])[ac]$", morph)
    if not clause or not form or not (v := BASE.get(clause[2])) or v.es.split()[0].endswith("se"):
        return
    if clause[1] == "are" and form[1] == "p":
        return "vont " + v.fr.lstrip("+"), "van a " + v.es
    if form[1] == "s" and clause[1] in {"am", "is"}:
        fr, es = ("je vais ", "voy a ") if clause[1] == "am" else ("va ", "va a ")
        return fr + v.fr.lstrip("+"), es + v.es


def regular_command(v, plural):
    f, e = infinitives(v)
    if v.es.split()[0].endswith("se") or f in {"vouloir", "pouvoir", "savoir", "être"}:
        return
    fr, es = PRESENT[v.base]
    if plural:
        fr, es = fr.split()[4], e[:-1] + "d"
    else:
        french = fr.split()[1]
        fr = french[:-1] if french.endswith("es") else french
        es = {
            "tener": "ten", "decir": "di", "hacer": "haz", "ir": "ve", "poner": "pon",
            "salir": "sal", "ser": "sé", "venir": "ven", "mantener": "mantén",
        }.get(e, es.split()[2])
    if f == "avoir":
        fr = "ayez" if plural else "aie"
    return v.fr.lstrip("+").replace(f, fr, 1), v.es.replace(e, es, 1)


def additional_phrase(morph, sense):
    if pair := volitive(morph, sense) or question(morph, sense) or imminent(morph, sense):
        return pair
    if re.search(r"V.v2[mfc]s/Sp1cs$", morph) and sense in OBJECT_COMMANDS:
        return OBJECT_COMMANDS[sense]
    if re.search(r"V.[jv]2[mfc][sp]$", morph) and sense == "you be":
        return ("soyez", "seáis") if morph.endswith("p") else ("sois", "seas")
    if re.search(r"V.j2[mfc][sp]$", morph) and sense == "you be afraid":
        return ("ayez peur", "tengáis miedo") if morph.endswith("p") else ("aie peur", "tengas miedo")
    if re.search(r"V.a$", morph) and sense in ABSOLUTES:
        return ABSOLUTES[sense]
    if re.search(r"V.c$", morph) and sense.startswith("by ") and (v := PROGRESSIVE.get(sense[3:])):
        if pair := simultaneous(v):
            return "en " + pair[0], pair[1]
    return participial_phrase(morph, sense) or passive_phrase(morph, sense)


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
    if pair := additional_phrase(morph, sense):
        return pair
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
        root = sense.removeprefix("do ")
        plural = imperative[1].lower() == "p"
        if forms := IMPERATIVES.get(root):
            return forms[plural]
        if root in PRESENT:
            return regular_command(BASE[root], plural)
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


SUBORDINATE_FORMS = {
    "present": {
        "he will belong": ("il appartient", "pertenece"),
        "she will belong": ("elle appartient", "pertenece"),
        "he will sell": ("il vend", "vende"),
        "he will cut off": ("il retranche", "corta"),
        "he shall repent": ("il se repent", "se arrepiente"),
        "it will reach": ("il atteint", "alcanza"),
        "it will be born": ("il naît", "nace"),
        "he will be willing": ("il consent", "acepta"),
        "she will be willing": ("elle consent", "acepta"),
    },
    "subjunctive": {
        "you should take back": ("tu reprennes", "recuperes"),
        "he should stretch out": ("il étende", "extienda"),
        "you should act corruptly": ("vous agissiez avec corruption", "actuéis con corrupción"),
        "i should sleep": ("je dorme", "duerma"),
        "you should learn": ("tu apprennes", "aprendas"),
        "they shall repent": ("ils se repentent", "se arrepientan"),
        "they shall continue": ("ils continuent", "continúen"),
    },
}


def subordinate_verb(morph, sense, mood):
    clause = CLAUSE.fullmatch(sense)
    if not clause or clause[2] not in ("will", "shall", "should", "will be"):
        return
    subject, tense, negative, root = clause.groups()
    person = subject_form(morph, subject)
    if not person:
        return
    if tense == "will be":
        root = "be " + root
    if pair := SUBORDINATE_FORMS[mood].get(sense):
        return pair
    if root == "repent" and subject == "you" and mood == "subjunctive":
        return ("vous vous repentiez", "os arrepintáis") if person[0] == 4 else ("tu te repentes", "te arrepientas")
    if root == "be willing" and subject == "you" and mood == "present":
        return ("vous consentez", "aceptáis") if person[0] == 4 else ("tu consens", "aceptas")
    forms = PRESENT if mood == "present" else SUBJUNCTIVE
    if root in forms:
        return conjugate(BASE[root], *person, mood, negative)
    if tense == "will be" and (verb := PARTICIPLE.get(clause[4])):
        passive = conjugate(verb, *person, "is", negative)
        if passive and mood == "present":
            return passive
        if passive:
            fr, es = conjugate(BASE["be"], *person, mood, negative)
            return fr + " " + passive[0].split()[-1], es + " " + passive[1].split()[-1]
    stem, _, target = root.rpartition(" ")
    if stem in forms and stem in DIRECT_OBJECTS | INDIRECT_OBJECTS and (stem != "bring" or target == "it"):
        if obj := object_pronouns(morph, BASE[stem], target):
            return conjugate(BASE[stem], *person, mood, negative, (*obj, target == "her"))


def raise_verb(gloss, previous, following):
    context = previous + following
    if "hand" in context:
        gloss[1] = gloss[1].replace("suscité", "relevé")
        gloss[2] = gloss[2].replace("suscitó", "levantó")
    elif "prophet" in previous or "a prophet" in previous:
        gloss[1] = gloss[1].replace("élevé", "suscité")
        gloss[2] = gloss[2].replace("levantado", "suscitado")
    elif any(word in context for word in ("dead", "christ", "lazarus", "having died", "it is sown", "decay", "having fallen asleep")) or (
        "third" in context and "day" in context or following[:1] == ["jesus"]
    ):
        gloss[1] = re.sub(r"\b(?:élev|élèv|suscit)", "ressuscit", gloss[1])
        gloss[2] = re.sub(r"\b(?:levant|suscit)", "resucit", gloss[2])


def revise_verbs(words, row):
    senses = [g[0].lower() if g else "" for g in row]
    for i, gloss in enumerate(row):
        if not gloss or len(gloss) != 3:
            continue
        sense = senses[i]
        morph = words[i]["morph"]
        if "V" not in morph:
            if morph == "HNp" and sense.startswith("is ") and i and senses[i - 1] == "there":
                if i + 1 < len(row) and senses[i + 1].startswith("in ") and len(row[i - 1]) == 3:
                    row[i - 1][1:] = "là", "allí"
                    gloss[2] = gloss[2].replace("es ", "está ", 1)
            elif morph == "HR/Np" and sense.startswith("belong to ") and i >= 2 and senses[i - 2].endswith((" brother", " sister")):
                gloss[1] = gloss[1].replace("appartiennent à ", "de ", 1)
                gloss[2] = gloss[2].replace("pertenecen a ", "de ", 1)
            continue
        strong = words[i]["strong"].split("/")[-1]
        following = senses[i + 1:i + 4]
        previous = senses[max(0, i - 5):i]
        if morph.endswith("3fs") and sense.startswith("and it will ") and gloss[1].startswith("et il "):
            j = next((j for j in range(i - 1, max(-1, i - 6), -1) if "V" in words[j]["morph"]), None)
            if j is not None and words[j]["morph"].endswith("3fs") and row[j] and len(row[j]) == 3:
                if senses[j].startswith(("it will ", "and it will ")) and row[j][1].startswith(("elle ", "et elle ")):
                    gloss[1] = gloss[1].replace("et il ", "et elle ", 1)
        if strong == "H5927" and morph == "HVhi2ms" and sense == "you will take up":
            gloss[1:] = "tu feras monter", "harás subir"
        elif strong == "H3212" and sense.endswith(" brought") and following[:1] in (["him"], ["her"], ["them"]):
            gloss[1] = gloss[1].replace("apporté", "conduit")
        elif strong == "H1961" and sense == "i was" and following and re.fullmatch(r"HV.rmsa", words[i + 1]["morph"]):
            gloss[2] = "estaba"
        elif strong == "H1692" and sense == "it clings" and "my self" in following:
            gloss[1] = "s’attache"
            subject = row[i + 1 + following.index("my self")]
            if len(subject) == 3:
                subject[1:] = "mon âme", "mi alma"
        elif strong == "H1692" and sense == "it clings" and following[:1] == ["my bones"]:
            gloss[1:] = "s’attachent", "se apegan"
        elif sense == "to keep" and following[:1] == ["exceedingly"] and words[i + 1]["strong"] == "H3966":
            if len(row[i + 1]) == 3:
                row[i + 1][1:] = "avec grand soin", "con mucho cuidado"
        elif strong == "G1911" and sense == "were breaking" and previous[-1:] == ["waves"]:
            gloss[1:] = "se brisaient", "rompían"
        elif strong == "G5420" and sense in {"may be stopped", "will be stopped"}:
            gloss[1] = gloss[1].replace("cessé", "fermé" if "mouth" in previous else "étouffé")
            gloss[2] = gloss[2].replace("cesad", "cerrad" if "mouth" in previous else "silenciad")
        elif strong == "H7665" and morph == "HVNp3ms" and sense == "it is broken":
            gloss[2] = "se ha roto"
        elif strong == "H1961" and morph == "HR/Vqc" and sense == "to be" and following and following[0].split(" ")[0] in {"on", "in", "with"}:
            if following[0] == "on":
                gloss[1:] = "pour être", "para estar"
            else:
                gloss[2] = "estar"
        elif strong == "H995" and morph == "HVhrmsa" and sense == "understanding" and i and row[i - 1] and len(row[i - 1]) == 3:
            if previous[-1].endswith((" man", " person", " son")):
                gloss[1] = "avisée" if row[i - 1][1].endswith(" personne") else "avisé"
                gloss[2] = "entendida" if row[i - 1][2].endswith(" persona") else "entendido"
        elif strong == "G1510" and morph == "V-FDI-3S" and sense == "will be":
            if previous[-1:] == ["there"] and following[:2] == ["the", "weeping"]:
                gloss[1:] = "il y aura", "habrá"
            elif "there" in previous:
                gloss[2] = "estará"
        elif strong == "G1453" and "rais" in sense:
            raise_verb(gloss, previous, senses[i + 1:i + 6])
        elif strong == "G0533":
            if "himself" in following:
                gloss[1:] = "qu’il renonce", "que renuncie"
                if following[0] == "himself" and len(row[i + 1]) == 3:
                    row[i + 1][1:] = "à lui-même", "a sí mismo"
            else:
                gloss[1] = re.sub(r"\bni(?=é|er|es)", "reni", gloss[1])
        elif strong == "H1984" and sense == "and are praising" and "we" in previous:
            gloss[1:] = "et nous louons", "y alabamos"
        elif strong == "H3318" and sense == "by bringing out" and following[:1] == ["a bad report"]:
            gloss[1:] = "en répandant", "difundiendo"
            if len(row[i + 1]) == 3:
                row[i + 1][1:] = "un mauvais rapport", "un mal informe"
        elif strong == "H6965" and sense == "to raise up" and following[:1] == ["land"]:
            gloss[1:] = "pour relever", "para restaurar"
        elif strong == "H3045" and sense == "so let us know" and following[:1] == ["them"]:
            gloss[1:] = "que nous connaissions", "que conozcamos"
        elif strong == "H1961" and sense == "and i have been" and following[:1] == ["going about"]:
            gloss[1:] = "et j’allais", "y he estado"
            if len(row[i + 1]) == 3:
                row[i + 1][1:] = "çà et là", "de un lado a otro"
        elif strong == "H5927" and sense == "they have come up" and "my transgressions" in previous:
            gloss[1] = "elles sont montées"
        elif strong == "H1826" and sense == "and they may be silent" and "and they waited" in previous:
            gloss[1:] = "et ils gardaient le silence", "y guardaban silencio"
        elif sense == "to seize" and (words[i]["strong"].startswith("Hl/") or previous[-1:] == ["went out"]):
            gloss[1:] = "pour saisir", "para apresar"
        elif strong == "H5186" and sense == "and he bent down" and following[:1] == ["heavens"]:
            gloss[1:] = "et il inclina", "y dobló"
        elif strong == "H3254" and "repeated" in sense and following:
            j = i + 1 + (following[0] == "again")
            if j < len(row) and senses[j].startswith("to ") and len(row[j]) == 3:
                if sense == "and they repeated":
                    gloss[1:] = "et ils continuèrent à", "y volvieron a"
                elif sense == "and he repeated":
                    gloss[1:] = "et il continua à", "y volvió a"
        elif strong == "H1961" and sense == "it came" and i and senses[i - 1] == "which" and following[:1] == ["to"]:
            gloss[1:] = "parvint", "llegó"
            if len(row[i + 1]) == 3:
                row[i + 1][1:] = "à", "a"
        elif i and senses[i - 1].endswith(" began") and sense.startswith("to ") and not gloss[1].startswith("à "):
            gloss[1:] = "à " + gloss[1], "a " + gloss[2]
        elif strong == "H5413" and sense == "it will pour out" and "my rage" in following:
            gloss[1:] = "elle se déversera", "se derramará"
        elif strong == "H7760" and sense == "you appointed" and "compassion" in following:
            gloss[1:] = "tu as montré", "mostraste"
        elif strong == "H1961" and sense == "and they belonged" and following[:1] == ["shearers"]:
            gloss[1:] = "et ils travaillaient", "y trabajaban"
            if len(following) > 1 and following[1].startswith("to ") and len(row[i + 2]) == 3:
                owner = row[i + 2]
                owner[1:] = re.sub("^à ", "pour ", owner[1]), re.sub("^a ", "para ", owner[2])
        elif strong == "G3860" and "betrayed" in sense and any(s in following for s in ("to the", "into", "to you")):
            gloss[1] = gloss[1].replace("trahi", "livré")
            gloss[2] = gloss[2].replace("traicionado", "entregado")
        elif sense == "were stirring up":
            if "crowd" in following:
                gloss[1:] = "ameutaient", "alborotaban"
            elif "sea the" in following:
                gloss[1:] = "agitaient", "agitaban"
        elif sense == "stirring up" and strong == "G4531":
            gloss[1:] = "agitant", "agitando"
        elif sense.endswith((" knew", " belonged")) and gloss[1].endswith((" su", " appartenu")):
            subject, _, action = sense.removeprefix("and ").partition(" ")
            if action in ("knew", "belonged") and subject in PERSON and (person := subject_form(morph, subject)):
                fr, es = conjugate(PAST[action], *person, "imperfect", False)
                gloss[1:] = ("et " + fr, "y " + es) if sense.startswith("and ") else (fr, es)
        elif i and (" will " in sense or " shall " in sense or " should " in sense):
            j = i - 1
            if j and senses[j] == "not":
                j -= 1
            link = senses[j].removeprefix("and ")
            if link in ("if", "certainly if"):
                mood = "present"
            elif link in ("lest", "unless", "so that", "in order that", "before", "until"):
                mood = "subjunctive"
            elif link == "that" and "who" in senses[:j] and "am i" in senses[:j]:
                mood = "subjunctive"
                if sense == "i will be":
                    sense = "i will become"
            else:
                continue
            if pair := subordinate_verb(morph, sense, mood):
                fr, es = pair
                if gloss[1].startswith("cela ") and fr.startswith("il "):
                    fr = "cela " + fr[3:]
                gloss[1:] = fr, es
                if link in ("before", "until") and len(row[j]) == 3:
                    row[j][1:] = ("avant que", "antes de que") if link == "before" else ("jusqu’à ce que", "hasta que")
