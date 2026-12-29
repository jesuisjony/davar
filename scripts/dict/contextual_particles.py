import re

PARTICLES = {
    "about": ("au sujet de", "acerca de"),
    "after": ("après", "después de"),
    "again": ("de nouveau", "de nuevo"),
    "against": ("contre", "contra"),
    "alas": ("hélas", "ay"),
    "alike": ("de même", "por igual"),
    "also": ("aussi", "también"),
    "amen": ("amen", "amén"),
    "among": ("parmi", "entre"),
    "and": ("et", "y"),
    "and also": ("et aussi", "y también"),
    "and yet": ("et pourtant", "y sin embargo"),
    "apart from": ("à part", "aparte de"),
    "as": ("comme", "como"),
    "at": ("à", "en"),
    "as far as": ("jusqu’à", "hasta"),
    "as much as": ("autant que", "tanto como"),
    "as to": ("quant à", "en cuanto a"),
    "as well as": ("ainsi que", "así como"),
    "because": ("parce que", "porque"),
    "because of": ("à cause de", "a causa de"),
    "before": ("devant", "ante"),
    "behind": ("derrière", "detrás de"),
    "behold": ("voici", "he aquí"),
    "beneath": ("sous", "debajo de"),
    "beside": ("à côté de", "al lado de"),
    "between": ("entre", "entre"),
    "beyond": ("au-delà de", "más allá de"),
    "but": ("mais", "pero"),
    "by": ("par", "por"),
    "during": ("pendant", "durante"),
    "especially": ("surtout", "especialmente"),
    "even": ("même", "incluso"),
    "except": ("sauf", "excepto"),
    "exceedingly": ("extrêmement", "en extremo"),
    "far be it": ("loin de là", "de ningún modo"),
    "for": ("pour", "para"),
    "for sake of": ("pour", "por"),
    "for the sake of": ("pour", "por"),
    "from": ("de", "de"),
    "from above": ("d’en haut", "de arriba"),
    "from here": ("d’ici", "de aquí"),
    "from now": ("désormais", "desde ahora"),
    "from then": ("dès lors", "desde entonces"),
    "from there": ("de là", "de allí"),
    "from under": ("de dessous", "de debajo de"),
    "from where": ("d’où", "de dónde"),
    "here": ("ici", "aquí"),
    "here am i": ("me voici", "aquí estoy"),
    "hither": ("ici", "aquí"),
    "however": ("cependant", "sin embargo"),
    "if": ("si", "si"),
    "if not": ("sinon", "si no"),
    "immediately": ("aussitôt", "enseguida"),
    "in": ("dans", "en"),
    "in order": ("afin de", "para"),
    "in order that": ("afin que", "para que"),
    "in this place": ("en ce lieu", "en este lugar"),
    "instead": ("au contraire", "en cambio"),
    "into": ("dans", "en"),
    "is there": ("y a-t-il", "hay"),
    "just as": ("tout comme", "así como"),
    "lest": ("de peur que", "para que no"),
    "like": ("comme", "como"),
    "like this": ("ainsi", "así"),
    "likewise": ("de même", "igualmente"),
    "maybe": ("peut-être", "quizá"),
    "more than": ("plus que", "más que"),
    "never": ("jamais", "nunca"),
    "no": ("non", "no"),
    "nor": ("ni", "ni"),
    "not": ("ne… pas", "no"),
    "not yet": ("pas encore", "todavía no"),
    "now": ("maintenant", "ahora"),
    "o": ("ô", "oh"),
    "of": ("de", "de"),
    "of whom": ("de qui", "de quien"),
    "often": ("souvent", "a menudo"),
    "on": ("sur", "sobre"),
    "on account of": ("à cause de", "a causa de"),
    "once": ("une fois", "una vez"),
    "one of": ("l’un de", "uno de"),
    "only": ("seulement", "solamente"),
    "opposite to": ("en face de", "frente a"),
    "or": ("ou", "o"),
    "outside": ("dehors", "fuera"),
    "over": ("au-dessus de", "sobre"),
    "perhaps": ("peut-être", "quizás"),
    "rather": ("plutôt", "más bien"),
    "so that": ("afin que", "para que"),
    "so then": ("ainsi donc", "así pues"),
    "someone": ("quelqu’un", "alguien"),
    "something": ("quelque chose", "algo"),
    "soon": ("bientôt", "pronto"),
    "still": ("encore", "todavía"),
    "suddenly": ("soudain", "de repente"),
    "that which": ("ce qui", "lo que"),
    "that which is": ("ce qui est", "lo que es"),
    "then": ("alors", "entonces"),
    "there": ("là", "allí"),
    "therefore": ("donc", "por tanto"),
    "three times": ("trois fois", "tres veces"),
    "through": ("à travers", "a través de"),
    "thus": ("ainsi", "así"),
    "to": ("à", "a"),
    "to whom": ("à qui", "a quien"),
    "together": ("ensemble", "juntos"),
    "toward": ("vers", "hacia"),
    "towards": ("vers", "hacia"),
    "under": ("sous", "debajo de"),
    "up to": ("jusqu’à", "hasta"),
    "upon": ("sur", "sobre"),
    "upwards": ("vers le haut", "hacia arriba"),
    "than": ("que", "que"),
    "when he": ("quand il", "cuando él"),
    "when she": ("quand elle", "cuando ella"),
    "very": ("très", "muy"),
    "well": ("bien", "bien"),
    "whatever": ("tout ce que", "lo que sea"),
    "when": ("quand", "cuando"),
    "where": ("où", "dónde"),
    "wherever": ("partout où", "dondequiera que"),
    "whether": ("si", "si"),
    "which": ("que", "que"),
    "while": ("pendant que", "mientras"),
    "whoever": ("quiconque", "quienquiera que"),
    "with": ("avec", "con"),
    "within": ("à l’intérieur de", "dentro de"),
    "without": ("sans", "sin"),
    "without cause": ("sans raison", "sin motivo"),
    "woe": ("malheur", "ay"),
    "woe to": ("malheur à", "ay de"),
}

PRONOUNS = {
    "1s": ("me", "moi", "mí", "myself", "moi-même", "mí mismo"),
    "2s": ("you", "toi", "ti", "yourself", "toi-même", "ti mismo"),
    "3ms": ("him", "lui", "él", "himself", "lui-même", "sí mismo"),
    "3fs": ("her", "elle", "ella", "herself", "elle-même", "sí misma"),
    "1p": ("us", "nous", "nosotros", "ourselves", "nous-mêmes", "nosotros mismos"),
    "2p": ("you", "vous", "vosotros", "yourselves", "vous-mêmes", "vosotros mismos"),
    "3mp": ("them", "eux", "ellos", "themselves", "eux-mêmes", "sí mismos"),
    "3fp": ("them", "elles", "ellas", "themselves", "elles-mêmes", "sí mismas"),
}

PREPOSITIONS = {
    "to": ("à", "a"),
    "for": ("pour", "para"),
    "with": ("avec", "con"),
    "in midst of": ("au milieu de", "en medio de"),
    "from": ("de", "de"),
    "of": ("de", "de"),
    "in": ("en", "en"),
    "on": ("sur", "sobre"),
    "over": ("au-dessus de", "sobre"),
    "before": ("devant", "ante"),
    "after": ("après", "después de"),
    "against": ("contre", "contra"),
    "by": ("par", "por"),
    "like": ("comme", "como"),
    "among": ("parmi", "entre"),
    "from with": ("d’auprès de", "de junto a"),
    "from before": ("de devant", "de delante de"),
    "from on": ("de dessus", "de encima de"),
    "instead of": ("à la place de", "en lugar de"),
    "because of": ("à cause de", "a causa de"),
    "towards": ("vers", "hacia"),
    "without": ("sans", "sin"),
}

COPULA = {
    "am": ("je suis", "estoy", "soy"),
    "is": ("est", "está", "es"),
    "are": ("sont", "están", "son"),
    "was": ("était", "estaba", "era"),
    "were": ("étaient", "estaban", "eran"),
    "will be": ("sera", "estará", "será"),
}

RELATIVES = {
    "the one who": ("celui qui", "el que"),
    "one who": ("celui qui", "el que"),
    "the one whom": ("celui que", "a quien"),
    "of the one": ("de celui", "del que"),
    "of the one who": ("de celui qui", "del que"),
    "those who": ("ceux qui", "los que"),
    "those whom": ("ceux que", "a quienes"),
    "for those who": ("pour ceux qui", "para los que"),
    "the one": ("celui", "el que"),
    "those": ("ceux", "esos"),
    "this": ("ceci", "esto"),
    "from this": ("de ceci", "de esto"),
    "this man": ("cet homme", "este hombre"),
    "this one": ("celui-ci", "este"),
    "that one": ("celui-là", "ese"),
    "who": ("qui", "quien"),
    "whom": ("que", "a quien"),
    "who is": ("qui est", "quien es"),
    "which is": ("qui est", "que es"),
    "which not": ("qui ne… pas", "que no"),
    "he who": ("celui qui", "el que"),
    "you who are": ("vous qui êtes", "vosotros que sois"),
}

SUBJECTS = {
    "1s": {"i": ("je", "yo"), "am i": ("suis-je", "soy yo")},
    "2s": {"you": ("tu", "tú"), "are you": ("es-tu", "eres tú")},
    "2p": {"you": ("vous", "vosotros"), "are you": ("êtes-vous", "sois vosotros")},
    "3ms": {"he": ("il", "él"), "that": ("celui-là", "ese")},
    "3fs": {"she": ("elle", "ella"), "that": ("celle-là", "esa")},
    "3mp": {"they": ("ils", "ellos"), "are they": ("sont-ils", "son ellos")},
    "3fp": {"they": ("elles", "ellas"), "are they": ("sont-elles", "son ellas")},
}


def pronoun_phrase(person, feminine, sense):
    obj, fr, es, reflexive, reflexive_fr, reflexive_es = PRONOUNS[person]
    if feminine and person.startswith("2"):
        es = es.replace("vosotros", "vosotras")
        reflexive_es = reflexive_es.replace("vosotros", "vosotras").replace("mismo", "misma")
    if sense == "more than " + obj:
        return ("plus qu’" if fr.startswith("e") else "plus que ") + fr, "más que " + {"mí": "yo", "ti": "tú"}.get(es, es)
    if sense in SUBJECTS.get(person, {}):
        subject_fr, subject_es = SUBJECTS[person][sense]
        return subject_fr, subject_es.replace("vosotros", es)
    if sense == reflexive:
        return reflexive_fr, reflexive_es.replace("mí mismo", "yo mismo").replace("ti mism", "tú mism")
    if sense.startswith("her ") and obj == "her":
        sense = sense[4:] + " her"
    prep, _, pronoun = sense.rpartition(" ")
    if pronoun == reflexive:
        fr, es = reflexive_fr, reflexive_es
    elif pronoun == "it" and person in {"3ms", "3fs"}:
        fr, es = "cela", "ello"
    elif pronoun != obj:
        return
    verb_fr = verb_es = ""
    for verb, (fr_form, location, identity) in COPULA.items():
        if prep.startswith(verb + " "):
            prep = prep.removeprefix(verb + " ")
            es_form = identity if prep in {"to", "of", "from", "for", "like"} else location
            if prep == "to":
                prep = "for"
            verb_fr, verb_es = fr_form + " ", es_form + " "
            break
    if prep == "among" and person.endswith("s"):
        return
    if prep not in PREPOSITIONS:
        return
    fr_prep, es_prep = PREPOSITIONS[prep]
    if prep == "like":
        es = {"mí": "yo", "ti": "tú"}.get(es, es)
    if prep == "with" and es in {"mí", "ti"}:
        es_phrase = "conmigo" if es == "mí" else "contigo"
    else:
        es_phrase = es_prep + " " + es
    return verb_fr + (fr_prep + " " + fr).replace("de e", "d’e"), verb_es + es_phrase


def object_particle(strong, morph, sense):
    if strong in {"Hl", "Hb"} and morph.startswith("HR/Sp"):
        key = morph[-3:]
        pronouns = {
            "1cs": ("me", "me", "me"), "1cp": ("us", "nous", "nos"),
            "2ms": ("you", "te", "te"), "2fs": ("you", "te", "te"),
            "2mp": ("you", "vous", "os"), "2fp": ("you", "vous", "os"),
            "3ms": ("him", "le", "lo"), "3fs": ("her", "la", "la"),
            "3mp": ("them", "les", "los"), "3fp": ("them", "les", "las"),
        }
        if key in pronouns:
            en, fr, es = pronouns[key]
            if sense == en or (sense == "it" and key in {"3ms", "3fs"}):
                return fr, es
    if strong == "G0846":
        if sense == "it" and morph in {"P-DSF", "P-DSM", "P-DSN", "P-GSF", "P-GSN", "P-GSM"}:
            return "cela", "ello"
        if sense == "them" and morph in {"P-GPN", "P-GPF", "P-DPF"}:
            return ("elles", "ellas") if morph.endswith("F") else ("eux", "ellos")
    if strong in {"G3367", "G3762"}:
        if sense in {"no one", "none", "not one"}:
            if morph.endswith("N"):
                return "rien", "nada"
            if sense == "no one":
                return "personne", "nadie"
            return ("aucune", "ninguna") if morph.endswith("F") else ("aucun", "ninguno")
        if sense == "nothing":
            return "rien", "nada"


def particle_phrase(strong, morph, sense):
    if pair := object_particle(strong, morph, sense):
        return pair
    if strong.startswith("Hc/") and morph.startswith("HC/") and sense.startswith("and "):
        pair = particle_phrase(strong[3:], "H" + morph[3:], sense[4:])
        if pair:
            return "et " + pair[0], "y " + pair[1]
        return
    if not re.match(r"^(?:[HA][RTPDC]|[PFRDTKXI]-|ADV|CONJ|COND|PRT|PREP|INJ)", morph):
        return
    if re.search(r"/[NAV]", morph) and strong.split("/")[-1] not in {"H6440", "H8432"}:
        return
    if morph.startswith(("HTi", "ATi", "I-")):
        question = {
            "who": ("qui", "quién"),
            "whom": ("qui", "a quién"),
            "what": ("quoi", "qué"),
            "what is": ("qu’est-ce que", "qué es"),
            "how much": ("combien", "cuánto"),
        }.get(sense)
        if question:
            return question
    if strong == "G2443" and sense == "that":
        return "afin que", "para que"
    if sense == "that" and morph.startswith(("CONJ", "HC", "PREP", "HTr")):
        return "que", "que"
    if sense in {"that", "which"} and morph.startswith(("T-N", "R-N")):
        return "qui", "que"
    if sense == "that" and morph.startswith(("T-A", "R-A")):
        return "que", "que"
    if morph.startswith("T-") and sense in {"with the", "for the", "in the", "on the", "by the"}:
        prefix = PARTICLES[sense[:-4]]
        article = {
            "SM": ("le", "el"), "SF": ("la", "la"), "SN": ("le", "el"),
            "PM": ("les", "los"), "PF": ("les", "las"), "PN": ("les", "los"),
        }.get(morph[3:5])
        if article:
            return prefix[0] + " " + article[0], prefix[1] + " " + article[1]
    if sense == "you who are" and morph.startswith("T-VS"):
        return "toi qui es", "tú que eres"
    if sense == "before" and strong in {"Hb/H2962", "G4250", "G4253"}:
        return "avant", "antes"
    if sense == "for" and strong in {"G1223", "G0473", "H1157"}:
        return "pour", "por"
    if sense == "since" and morph == "CONJ":
        return "puisque", "puesto que"
    if sense == "yet":
        return ("pourtant", "sin embargo") if morph == "CONJ" else ("encore", "todavía")
    if sense in {"same", "that very"} and morph.startswith(("D-", "P-")):
        if morph[3:4] == "P":
            return "mêmes", "mismas" if morph.endswith("F") else "mismos"
        return "même", "misma" if morph.endswith("F") else "mismo"
    if sense in {"this one", "that one", "the one", "the one who", "those", "those who"}:
        if morph.endswith(("F", "fs", "fp")):
            return {
                "this one": ("celle-ci", "esta"),
                "that one": ("celle-là", "esa"),
                "the one": ("celle", "la que"),
                "the one who": ("celle qui", "la que"),
                "those": ("celles", "esas"),
                "those who": ("celles qui", "las que"),
            }[sense]
    if sense == "as many as" and morph.startswith("K-"):
        if morph.endswith("F"):
            return "toutes celles qui", "cuantas"
        return "tous ceux qui", "cuantos"
    if sense == "that" and morph.startswith("D-"):
        return {
            "SM": ("celui-là", "ese"), "SF": ("celle-là", "esa"),
            "SN": ("cela", "eso"), "PM": ("ceux-là", "esos"),
            "PF": ("celles-là", "esas"), "PN": ("ceux-là", "esos"),
        }.get(morph[3:5])
    if sense in PARTICLES:
        return PARTICLES[sense]
    if sense in RELATIVES:
        return RELATIVES[sense]
    suffix = re.search(r"(?:Sp|Pp)([123])([mfc])([sp])$", morph)
    if suffix:
        person, gender, number = suffix.groups()
    elif greek := re.fullmatch(r"[PF]-([123]?)[NADG]([SP])([MF]?)", morph):
        person, number, gender = greek.groups()
        person = person or "3"
        number, gender = number.lower(), gender.lower()
        if sense.startswith("to ") and "D" not in morph:
            return
    else:
        return
    key = person + (gender if person == "3" else "") + number
    if key in PRONOUNS:
        return pronoun_phrase(key, gender == "f", sense)


OBJECT_VERBS = {
    "H157", "H398", "H559", "H977", "H1129", "H1288", "H1540", "H1696",
    "H2372", "H2672", "H3045", "H3423", "H3559", "H3772", "H3789", "H3947",
    "H4390", "H4672", "H5046", "H5087", "H5157", "H5193", "H5221", "H5375",
    "H5414", "H5647", "H5800", "H6213", "H6299", "H6680", "H6942", "H7069",
    "H7126", "H7200", "H7408", "H7592", "H7665", "H7760", "H7971", "H8085",
    "H8130", "H8210",
}
NEUTER_PARTICIPLES = {
    "having taken place": ("a eu lieu", "ocurrió"),
    "having happened": ("s’est passé", "sucedió"),
    "having come to pass": ("s’est produit", "ocurrió"),
    "having been spoken": ("a été dit", "se dijo"),
    "spoken": ("a été dit", "se dijo"),
    "said": ("a été dit", "se dijo"),
    "written": ("est écrit", "está escrito"),
    "having been sown": ("a été semé", "se sembró"),
    "remaining": ("reste", "queda"),
}


def revise_relative(words, row, strongs, i):
    if strongs[i + 1:i + 3] == ["H3605", "H8085"]:
        row[i][1] = "que"
        return
    j = i + 1
    if j < len(row) and words[j]["morph"] == "HTn":
        j += 1
    if j >= len(row) or not row[j]:
        return
    subject = words[j]["morph"].startswith(("HPp", "HNp"))
    verb = j + int(subject)
    if verb >= len(row) or strongs[verb] not in OBJECT_VERBS:
        return
    if not re.match(r"HV[qph][ipqr]", words[verb]["morph"]):
        return
    if verb + 1 < len(row) and words[verb + 1]["morph"] == "HTo":
        return
    relative = "qu’" if len(row[j]) == 3 and re.match("[aeiouéèêî]", row[j][1], re.I) else "que"
    action = row[verb]
    if strongs[verb] == "H1696" and action and len(action) == 3 and "parl" in action[1]:
        if i and strongs[i - 1] == "H1697":
            action[1] = action[1].replace("parla", "prononça").replace("parl", "prononc")
            action[2] = action[2].replace("habl", "pronunci")
        else:
            relative = "dont"
            if "habl" in action[2] and row[i][2] == "lo que":
                row[i][2] = "de lo que"
    row[i][1] = row[i][1].removesuffix("qui") + relative


def revise_particles(words, row):
    strongs = [word["strong"].split("/")[-1] for word in words]
    for i, gloss in enumerate(row):
        if not gloss or len(gloss) != 3:
            continue
        en, fr, es = gloss
        sense = en.lower()
        strong = strongs[i]
        morph = words[i]["morph"]
        following = row[i + 1] if i + 1 < len(row) else None
        previous = row[i - 1] if i else None
        if strong == "G4771" and sense == "you" and i and words[i - 1]["morph"].startswith("V-"):
            if previous and previous[0].endswith((" with", " on", " before")):
                if previous[0].endswith(" with") and morph == "P-2DS":
                    gloss[1:] = "avec toi", "contigo"
                continue
            infinitive = re.fullmatch(r"V-2?..N", words[i - 1]["morph"])
            if infinitive and morph in {"P-2AS", "P-2AP"} and strongs[i - 1] not in {
                "G0630G", "G1314", "G1321", "G1326", "G1492H", "G1629", "G2300", "G2559",
                "G3404", "G3936", "G4400", "G4717", "G4741", "G5180", "G5442I",
            }:
                continue
            if morph in {"P-2AS", "P-2DS"}:
                gloss[1:] = "te", "te"
            elif morph in {"P-2AP", "P-2DP"}:
                gloss[1:] = "vous", "os"
        elif strong == "G1438" and morph == "F-2APM" and following and following[0] == "do test":
            gloss[2] = "a vosotros mismos"
            if len(following) == 3:
                following[1:] = "éprouvez-vous", "probaos"
        elif strong == "G1909" and sense == "over" and previous and previous[0] == "was":
            if any(g and g[0] == "treasure" for g in row[i + 1:i + 4]):
                gloss[1:] = "chargé de", "responsable de"
                if following and following[0] == "all" and len(following) == 3:
                    following[1:] = "tout", "todo"
        elif strong == "G1537" and sense == "for" and following:
            objects = [g[0].lower() for g in row[i + 1:i + 3] if g]
            if "distress" in objects:
                gloss[1:] = "à cause de", "por"
            elif "years" in objects:
                gloss[1:] = "depuis", "desde hace"
                if following[0] == "many" and len(following) == 3:
                    following[1] = "de nombreuses"
            elif following[0].endswith(" time") or following[0] == "a denarius":
                gloss[2] = "por"
        elif strong == "H2351" and sense == "from outside":
            if previous and previous[0] == "to":
                gloss[1:] = "l’extérieur", "las afueras"
            elif following and following[0].startswith("of ") and not (previous and previous[0].endswith("measure")):
                gloss[1:] = "à l’extérieur", "fuera"
        elif strong == "H589" and sense == "i" and previous and previous[0].lower() in {"also", "and also"}:
            if not following or not following[0].startswith("am "):
                gloss[1] = "moi"
        elif strong == "Hl" and previous and previous[1:2] == ["souviens-toi"]:
            if sense in {"to me", "to them"}:
                gloss[1] = "de moi" if sense == "to me" else "d’eux"
        elif strong == "H7626" and sense == "to your tribes" and previous and previous[0].endswith("known"):
            gloss[1:] = "de vos tribus", "por vuestras tribus"
        if strong == "H1121" and sense == "o children":
            gloss[2] = "oh hijos"
        if sense == "anything" and es == "cualquier cosa" and any(g and g[0] in {"not", "and not"} for g in row[max(0, i - 4):i]):
            gloss[2] = "nada"
        if strong == "H5750" and sense == "again" and i >= 2 and row[i - 2] and row[i - 2][1:] in (["pas", "no"], ["et pas", "y no"]):
            row[i - 2][1] = row[i - 2][1].replace("pas", "ne…")
            gloss[1:] = ["plus", "más"]
        if strong == "G0846" and morph.startswith("P-D") and i:
            if strongs[i - 1] == "G0611" and sense in {"him", "her", "them", "to him", "to her", "to them"}:
                gloss[1:] = ("leur", "les") if morph[3] == "P" else ("lui", "le")
            elif sense == "to it" and strongs[i - 1] == "G1325" and morph == "P-DSN":
                gloss[1:] = "lui", "le"
        elif strong in {"G0891", "G2193", "G3360"} and sense == "until" and following:
            if re.fullmatch(r"V-2?..S-[123][SP]", words[i + 1]["morph"]):
                elide = len(following) == 3 and re.match("[aeiouéèêî]", following[1], re.I)
                gloss[1:] = "jusqu’à ce qu’" if elide else "jusqu’à ce que", "hasta que"
        elif strong == "G3756" and sense == "neither" and following and words[i + 1]["morph"].endswith("I-2P"):
            gloss[1:] = "ne… pas", "no"
            if following[1:2] == ["savez-vous"]:
                following[1] = "vous savez"
        elif strong == "G0302" and sense == "when" and previous and previous[1:] == ["jusqu’à", "hasta"]:
            gloss[1:] = "ce que", "que"
        elif strong == "G3753" and sense == "when" and previous and len(previous) == 3:
            if previous[1].split()[-1] in {"jour", "jours", "heure", "temps"}:
                gloss[1] = "où"
        elif strong == "G4413G" and morph == "A-ASN" and sense == "first":
            if not previous or not previous[0].endswith("the"):
                gloss[1] = "d’abord"
        elif strong == "G4771" and morph == "P-2GP" and sense == "of you" and previous and previous[1:] == ["tous", "todos"]:
            gloss[1:] = "vous", "vosotros"
        elif strong == "G3588" and sense == "which" and following and following[0].startswith(("is ", "are ")):
            if words[i + 1]["morph"].endswith("P-" + morph[2:]):
                gloss[1] = "qui"
        elif strong == "G3588" and sense == "who" and morph[3:4] == "P":
            gloss[2] = "que"
        elif strong == "G0846" and morph.startswith("P-A") and i and words[i - 1]["morph"].startswith("V-"):
            if sense in {"him", "her", "them"}:
                if morph[3] == "P":
                    gloss[1:] = ["les", "las" if morph[4] == "F" else "los"]
                else:
                    gloss[1:] = ["la", "la"] if morph[4] == "F" else ["le", "lo"]
        elif strong == "G3739" and morph.startswith("R-A") and sense == "which":
            if not i or words[i - 1]["morph"] != "PREP":
                gloss[1:] = ["que", "que"]
        elif strong in {"H575", "G4219"} and sense == "when":
            gloss[2] = "cuándo"
        elif strong == "H575" and sense == "where" and following and following[0] != "and where":
            gloss[2] = "dónde"
        elif strong in {"H4100", "G5101"} and fr == "quoi" and following and len(following) == 3:
            if re.search(r"-(je|tu|il|elle|on|nous|vous|ils|elles|ce)\b", following[1]):
                gloss[1] = "qu’" if re.match("[aeiouéèêî]", following[1]) else "que"
        elif strong == "H834" and sense == "that" and previous and len(previous) == 3 and following:
            if previous[1].split()[-1] == "tout" and previous[2].split()[-1] == "todo":
                if following[0].startswith(("is ", "was ", "belongs ", "belonged ", "will be ")):
                    gloss[1:] = "ce qui", "lo que"
                elif following[0].startswith(("he ", "she ", "they ", "you ", "we ", "I ")):
                    gloss[1:] = "ce qu’" if len(following) == 3 and re.match("[aeiouéèêî]", following[1], re.I) else "ce que", "lo que"
        elif strong == "H834" and sense in {"which", "that which"} and fr.endswith("qui"):
            revise_relative(words, row, strongs, i)
        elif strong == "G3588" and morph in {"T-ASN", "T-NSN"} and sense == "that":
            if following and len(following) == 3 and words[i + 1]["morph"].startswith("V-"):
                if pair := NEUTER_PARTICIPLES.get(following[0].lower()):
                    gloss[1:] = ["ce qui", "lo que"]
                    following[1:] = pair
        elif (strong, sense) in {("H2088", "from this"), ("H6311", "from here")} and following and following[0] == "and " + sense and len(following) == 3:
            gloss[1:] = "de ce côté", "de este lado"
            following[1:] = "et de l’autre", "y del otro"
        elif strong == "G1519" and sense == "over" and previous and previous[0].endswith("breaking"):
            gloss[1] = "sur"
        elif strong == "G1519" and sense == "to" and following and strongs[i + 1] == "G2917":
            gloss[1:] = "pour", "para"
        elif strong == "G1519" and strongs[i + 1:i + 3] == ["G3588", "G0165H"]:
            gloss[1:] = ["pour", "por"]
            age = row[i + 2]
            if age and len(age) == 3 and age[0] == "age" and following and len(following) == 3:
                gloss[2] = "para"
                following[1:] = ["l’", "la"]
                age[1:] = ["éternité", "eternidad"]
        elif strong == "H5439" and morph.endswith("Ncbpc") and fr.endswith("autour"):
            gloss[1:] = [fr + " de", es + " de"]
        elif strong == "H996" and sense.startswith("and between"):
            previous = next((row[j] for j in range(i - 1, max(-1, i - 8), -1) if strongs[j] == "H996"), None)
            if previous and len(previous) == 3 and "entre" in previous[1].split():
                previous[2] = previous[2].replace("entre mí", "entre yo").replace("entre ti", "entre tú")
                gloss[1] = fr.replace("et entre", "et")
                gloss[2] = {"y entre ti": "y tú", "y entre mí": "y yo"}.get(es, es.replace("y entre", "y"))
        elif i and strongs[i - 1] == "H7812" and row[i - 1] and len(row[i - 1]) == 3 and "prostern" in row[i - 1][1]:
            if sense.startswith("to ") and sense not in {"to his face", "to footstool of", "to mountain of"}:
                gloss[1] = re.sub(r"^(à|au|aux) ", lambda m: {"à": "devant ", "au": "devant le ", "aux": "devant les "}[m[1]], fr)
                gloss[2] = re.sub(r"^a(l?) ", lambda m: "ante el " if m[1] else "ante ", es)
        elif strong in {"H413", "H5921", "G4314"} and fr in {"vers", "et vers"} and sense in {"to", "and to", "unto"}:
            verb = next((
                strongs[j] for j in range(i - 1, max(-1, i - 9), -1)
                if re.match(r"(?:[HA](?:C/)?V|V-)", words[j]["morph"])
            ), None)
            if verb in {"H559", "H1696", "G2036", "G3004G", "G2980"}:
                gloss[1] = fr.replace("vers", "à")
            elif verb in {"H6908", "H6950", "H622"} and following:
                if following[0].lower() in {"david", "jeremiah", "ezra", "the king", "my lord"}:
                    gloss[1:] = ["autour de", "en torno a"]
