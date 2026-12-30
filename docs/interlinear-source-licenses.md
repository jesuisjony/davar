# Interlinear sources and licenses

Davar looks up glosses by word position and falls back to Strong's numbers. The [reader credits](../web/ATTRIBUTIONS.md) cover the source texts and the adapted dictionary entries.

## United Bible Societies dictionaries

Davar uses [ubsicap/ubs-open-license at cead258c2b143966d9890bbe8e38d375b5fff6a7](https://github.com/ubsicap/ubs-open-license/tree/cead258c2b143966d9890bbe8e38d375b5fff6a7/dictionaries). Each filename pattern covers English, Spanish, and French.

- [UBS Dictionary of Biblical Hebrew](https://github.com/ubsicap/ubs-open-license/tree/cead258c2b143966d9890bbe8e38d375b5fff6a7/dictionaries/hebrew) © United Bible Societies, 2023. Adapted from the Semantic Dictionary of Biblical Hebrew © 2000-2023 United Bible Societies. Files match `hebrew/JSON/UBSHebrewDic-v0.9.4-{en,es,fr}.JSON`.
- [UBS Dictionary of the Greek New Testament](https://github.com/ubsicap/ubs-open-license/tree/cead258c2b143966d9890bbe8e38d375b5fff6a7/dictionaries/greek) © United Bible Societies, 2023. Adapted from the Semantic Dictionary of Biblical Greek © United Bible Societies 2018-2023. That work adapts the Greek-English Lexicon of the New Testament Based on Semantic Domains, edited by J. P. Louw and Eugene Albert Nida, © United Bible Societies 1988, 1989. Files match `greek/JSON/UBSGreekNTDic-v1.1-{en,es,fr}.JSON`.

Both dictionaries and Davar's adaptations use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Retain the credits, identify changes, and share adaptations under the same license.

Davar selects the UBS meaning with the most references that supplies a usable gloss in each language. It pins specific senses for H430, H853 through H855 and H7225 to distinguish ambiguous readings. Glosses describe a Strong's family and can differ from the translation of a particular verse. English and Spanish fall back to the local lexicons. Missing French senses stay absent.

The pinned Greek files have no populated `Etymologies`. Davar labels `RelatedLemmas` as related words because a lexical relationship alone does not establish descent. Davar supplies editorial glosses for `G1510` and `H853`. The Greek dictionary indexes εἰμί under `G2258`, so Davar also uses its related words for `G1510`.

## Hebrew text and lexicon

The [Davar snapshot at 0ca41ac1c940a5ebedde17435b83dda841dd699d](https://github.com/jesuisjony/davar/tree/0ca41ac1c940a5ebedde17435b83dda841dd699d/data) pins the local inputs below.

- `data/oe/` contains the public domain Westminster Leningrad Codex (WLC) with [OSHB](https://github.com/openscriptures/morphhb) lemma and morphology data. Credit the Open Scriptures Hebrew Bible Project under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The [Hebrew Lexicon](https://github.com/openscriptures/HebrewLexicon) encoding is from the Open Scriptures Hebrew Bible Project under CC BY 4.0. The Brown-Driver-Briggs (BDB) and James Strong Hebrew dictionary texts are public domain. Davar extracts derivations from `<source>` in `data/dict/raw/HebrewStrong.xml`. It uses short definitions and `root_ref` in `data/dict/lexicon/words.json` with the root index in `data/dict/lexicon/roots.json`.

## Greek text and lexicon

Davar's primary Greek reading is the [SBL Greek New Testament](https://github.com/LogosBible/SBLGNT#license) (SBLGNT 2011), edited by Michael W. Holmes. Copyright © 2010 Society of Biblical Literature and Logos Bible Software. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Greek word tags (TAGNT) and English lexical data (TBESG) come from Tyndale House, Cambridge, and [STEPBible.org](https://STEPBible.github.io/STEPBible-Data) under CC BY 4.0. Davar aligns TAGNT tags with SBLGNT and extracts short glosses and etymological notes from the Greek preview lexicon. The preview in `data/greek/preview/` uses [STEPBible-Data revision 5de0a47f35f0fc13dfe1430d104e5db8a4285f9c](https://github.com/STEPBible/STEPBible-Data/tree/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c). Its Spanish definitions include adaptations of UBS Greek v1.0.

## Contextual glosses

Tyndale House, Cambridge, and [STEPBible.org](https://STEPBible.github.io/STEPBible-Data) provide TAGNT and TAHOT under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Both use [revision 5de0a47f35f0fc13dfe1430d104e5db8a4285f9c](https://github.com/STEPBible/STEPBible-Data/tree/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c/Translators%20Amalgamated%20OT%2BNT).

The build matches TAGNT by SBL edition and word reference using `parse_tagnt_line`. Like the readers, it uses the last record for each numeric Greek verse. For TAHOT, it matches Leningrad and Qere readings to OSHB by Hebrew chapter and verse, word position and consonants. Unmatched tokens keep their positions.

English drops verse labels, punctuation at word boundaries and supplied articles such as `[the]`. It keeps other supplied text without brackets. It omits angle-bracketed text when another word remains, keeps standalone articles and expands `<obj.>` to “direct object marker”. It joins Hebrew segments and moves a final possessive before its noun.

French and Spanish rules use the English sense, Strong's family, morphology and the lexicons above. They select verb forms by person, tense and voice, select articles by gender, number and case, and handle selected prepositions, Hebrew prefixes and construct nouns. A matching English sense can select the existing dictionary gloss unchanged. Greek nouns can match their Strong’s family across TAGNT variants when the English sense matches the dictionary. Singular genitives and datives supply a translated preposition when the English gloss includes one. Hebrew suffixes select pronouns by person and number. Possessives require a known target noun gender and a matching English possessor and noun. The translations preserve the lexicon’s spellings for the divine name. UBS adaptations remain under CC BY-SA 4.0.

### Provenance and coverage

Each `data/dict/interlinear/books/{book}.json` maps `chapter:verse` to an array in reader word order. A null slot or absent language uses the dictionary. Each populated slot contains `[en]` or `[en, fr, es]`. English defaults to STEPBible and French and Spanish default to rule-derived. The build applies Codex-reviewed (D60) translations as follows. No human review is claimed.

1. `REVIEWED_EN` and `REVIEWED_FR_ES` identify individual words by book, chapter, verse and one-based position.
2. [Reviewed forms](../scripts/dict/contextual_forms.tsv) supply French and Spanish when the full Strong’s code, morphology and lowercased English gloss match. Codex generated and reviewed these translations per distinct form and sense, not separately for each verse. Position-specific translations take precedence. A rule that adds a conjunction to a translated stem counts as rule-derived.
3. When adjacent Hebrew slots contain “there-” and “-fore” or “fore”, Codex renders the pair as “for / this reason”, “pour / cette raison” and “por / esta razón”. Both positions count as Codex-reviewed in all three languages. Other split words still need review.
4. [Model proposals](../scripts/dict/regloss.json) approved by Codex in the [D60 review log](../scripts/dict/regloss_d60.json) replace the earlier French and Spanish pair at the same book, verse and zero-based word index. The builder verifies the request hash against the verse context before applying each replacement. It credits only the final source.

- English adapts Genesis 1:1 words 1 and 2 to “In the beginning” and “created”.
- French and Spanish adapt selected words in Genesis 1:1–5, 1:10 and 2:1 and John 1:1–5 and 1:10. For example, John 1:3 uses different verb forms for the plural “all things” and singular “one thing”. The feminine pronouns in John 1:2–4 agree with “Parole” and “Palabra”.

Coverage uses all 443,669 reader words, including unmatched words. Dictionary fallback is excluded from the numerator.

| Language | STEPBible | Rule-derived | Codex-reviewed forms and positions | Codex-reviewed model proposals | Contextual total |
| --- | ---: | ---: | ---: | ---: | ---: |
| English | 437,972 (98.7159%) | 0 | 787 (0.1774%) | 0 | 438,759 (98.8933%) |
| French | 0 | 272,654 (61.4544%) | 122,193 (27.5415%) | 8,350 (1.8820%) | 403,197 (90.8779%) |
| Spanish | 0 | 272,654 (61.4544%) | 122,193 (27.5415%) | 8,350 (1.8820%) | 403,197 (90.8779%) |

The [noun table](../scripts/dict/contextual_nouns.tsv) supplies inflected nouns for the rules. Each row matches a Strong’s family, singular or plural number and English sense. Hebrew dual forms use the plural. The gender column gives French then Spanish gender, so “our year” can yield “notre année” and “nuestro año”. These compositions, cardinal numbers and adjective inflections count as rule-derived.

The builder reports coverage by testament. Hebrew Besorah editions are outside this corpus.

| Reader words | English | French | Spanish |
| --- | ---: | ---: | ---: |
| Hebrew OT (306,784) | 301,874 (98.3995%) | 279,178 (91.0015%) | 279,178 (91.0015%) |
| Greek NT (136,885) | 136,885 (100%) | 124,019 (90.6009%) | 124,019 (90.6009%) |

Coverage measures availability. The quality sample below evaluates whether the translation fits the verse.

Greek articles use each translation’s gender when an adjacent noun matches the article’s case, number and gender and the translated noun matches the noun table. For example, Mark 11:2 uses “le village” and “la aldea”. Hebrew preposition rules check the pronoun suffix against the English object before translating it.

### Quality sample

At `52a2949fb` Codex flagged 21 of 200 paired occurrences (10.5%). French had 17 errors (8.5%) and Spanish had 11 (5.5%). The review checked contextual sense, spelling and local grammar against nearby words. Each affected language counted once per token. The sample identified article agreement, spatial “before”, “word” in religious contexts and other corrections. These are baseline sample rates. A new sample is needed to estimate accuracy after the corrections.

To repeat the draw, traverse `scripts.books.load_books()` and each book’s stored verse and word order. Collect triples separately for books with and without `tagnt`. With one Python `random.Random(723)`, sample 100 Hebrew occurrences first and then 100 Greek occurrences without reseeding.

## Excluded sources

[Tischendorf 8th edition, morphgnt/tischendorf-data v2.8](https://github.com/morphgnt/tischendorf-data/blob/master/word-per-line/2.8/README.txt) is public domain. Davar could offer it as a separate edition later.

Do not scrape logosklogos.com. The site reserves all rights and includes the copyrighted Reina Valera 1960.

## Reproduction

Run `python3 scripts/dict/build_interlinear_glosses.py` at the repository root to regenerate `data/dict/interlinear/entries.json`. For an offline build, pass `--source-dir` with a directory containing all six pinned JSON files. Keep the raw downloads outside the repository.

Run `python3 -m scripts.dict.build_contextual_glosses` from the same directory to build the book files and report coverage. For offline use, pass `--source-dir` with the six original TAGNT and TAHOT text files from the pinned revision's `Translators Amalgamated OT+NT` folder.
