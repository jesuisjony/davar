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
