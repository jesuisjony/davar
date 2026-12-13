# Instance policy v1.2

The reader pins manual references first. The build ranks the remaining examples
with `verse-prominence-1`. Full reference lists stay available for export.
The reader shows up to 500 examples when the entry has at least 1,000 references.

## Ranking

The first occurrence in Bible order earns 0.30. The first occurrence in each
subsequent section earns 0.10. The sections are Torah, Neviim, Ketuvim, and Besorah.

OpenBible.info cross-reference votes contribute up to 0.40. Shaul citations
contribute up to 0.20. For each signal, divide `log1p(count)` by the largest
`log1p(count)` for that entry. A missing signal contributes zero.

Each selection subtracts 0.015 from the remaining scores in the same book
and 0.005 from those in the same section. This favors variety among close
scores. Bible order breaks ties. Explicitly scored records retain the original
source ranking and medium-tier book grouping.

## Rebuild the ranked lists

The build reads the committed `instance_signals.tsv`. It runs offline from the
repository root.

```sh
python -m scripts.dict.instance_counts
python -m scripts.dict.apply_instance_policy --write
python -m pytest tests/test_instance_policy.py tests/test_instance_counts.py tests/test_delitzsch_review.py -q
python -m scripts.dict.benchmark_instance_policy
```

The updater reads individual lexicon files to preserve duplicate findings.
It validates entries before writing. The audit report is
`data/dict/reports/instance_policy.json.gz`.

## Refresh the signal table

Download [Bible Cross References from OpenBible.info](https://a.openbible.info/data/cross-references.zip)
under CC BY. Extract `cross_references.txt`. The current table uses the
2026-12-07 release. Pass the file and the Shaul content directory to the extractor.

```sh
python -m scripts.dict.extract_instance_signals cross_references.txt /path/to/shaul/content
```

The extractor sums positive votes at both ends of each link. It counts
references from Shaul note frontmatter and skips templates. Both sources
credit the first verse of a range. The table contains only aggregate counts.
