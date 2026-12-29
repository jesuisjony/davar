# Interlinear review for #723

The baseline is 5694472fa. The final build is f4610be43. The before and after screenshots cover John 1:1 in Greek and Hutter Hebrew and Genesis 1:1 in Hebrew. Web used Chrome with local Greek preview. Mobile used Expo web in Chrome. The two final interlinear rows have the same checksums as the screenshot build.

## Contextual coverage

| Corpus | English | French | Spanish |
| --- | --- | --- | --- |
| Hebrew OT | 95.46% → 98.40% | 56.27% → 73.92% | 56.27% → 73.92% |
| Greek NT | 100% → 100% | 67.64% → 75.98% | 67.64% → 75.98% |
| Both | 96.86% → 98.89% | 59.78% → 74.55% | 59.78% → 74.55% |

The builder counted 443,669 positions. French and Spanish each have 117,365 Codex-reviewed and 213,410 rule-derived glosses. English has 437,972 STEPBible and 787 Codex-reviewed glosses. Reader fallback contributes zero. Every baseline verse kept its length and all occupied language slots remained populated at their original indices.

The Greek article audit found 11,121 adjacent translated noun pairs for the, of the and to the. The paired gender lexicon covered 9,661. No singular article gender conflicts remained in that set. The remaining 1,460 include proper names and phrases outside the lexicon. Their agreement is not certified.

## Codex review

The final draw used Python random.Random(87231229).sample over all populated triples in load_books, verses and word order. Each row counts once if either language has an error. Indices start at zero. The 200 pairs include 140 OT and 60 NT. Four pairs raised concerns (2%). The quantifier fix in Joshua 9:21 removed one. Three remain flagged (1.5% on the same draw). This recheck is not a new independent accuracy estimate. The sample contains no human judgments.

An earlier diagnostic draw of 205 pairs used seed 72398261. It prompted corrections to así que and two Hebrew prepositional phrases. The final draw used a separate seed.
