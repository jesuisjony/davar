# Interlinear sources and licenses

Davar indexes glosses by Strong's number. The [reader credits](../web/ATTRIBUTIONS.md) cover the source texts and the adapted dictionary entries.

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

## Excluded sources

[Tischendorf 8th edition, morphgnt/tischendorf-data v2.8](https://github.com/morphgnt/tischendorf-data/blob/master/word-per-line/2.8/README.txt) is public domain. Davar could offer it as a separate edition later.

Do not scrape logosklogos.com. The site reserves all rights and includes the copyrighted Reina Valera 1960.

## Reproduction

Run `python3 scripts/dict/build_interlinear_glosses.py` at the repository root to regenerate `data/dict/interlinear/entries.json`. For an offline build, pass `--source-dir` with a directory containing all six pinned JSON files. Keep the raw downloads outside the repository.
