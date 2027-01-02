# Greek Besorah importer

Reproducible TAGNT / TBESG importer for the SBLGNT reading edition. This does not wire Greek into web or mobile.

Official revision: `STEPBible/STEPBible-Data` `5de0a47f35f0fc13dfe1430d104e5db8a4285f9c`.

```text
PYTHONPATH=. python -m scripts.greek fetch --ubs
PYTHONPATH=. python -m scripts.greek import --source-dir data/greek/source/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c --output-dir data/greek/sblgnt-tagnt/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c
PYTHONPATH=. python -m scripts.greek define --import-dir data/greek/sblgnt-tagnt/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c --ubs data/greek/source/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c/UBSGreekNTDic-v1.1-es.JSON --output-dir data/greek/definitions/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c
PYTHONPATH=. python -m scripts.greek translate --dry-run
PYTHONPATH=. python -m scripts.greek translate
PYTHONPATH=. python -m scripts.greek check --import-dir data/greek/sblgnt-tagnt/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c
```

`fetch` verifies git blob SHAs recorded in `docs/greek-besorah-source-licenses.md`. `import` rebuilds twice and refuses output that is not byte-stable. `define` stores English TBESG as the approved baseline, maps UBS Spanish only with lemma and sense evidence, and leaves leftover Spanish plus all Hebrew as `draft`. `translate` fills those drafts through the shared OpenRouter client in `python -m scripts.translate` (use `--dry-run` or `--fake` until credits are available). Put `OPENROUTER_API_KEY` in the repo-root `.env` (see `.env.example`). The cache at `data/greek/definitions/<revision>/translation-cache.json` skips identical English and is reapplied after every `define` / `publish-preview`.

Tests use committed fixtures. They do not download the official ~48 MB source files. `publish-preview` writes compact JSON and drops duplicated per-word transliteration objects so the runtime bundle stays under Cloudflare Pages' 25 MiB file limit. The published tree is mirrored to `data/greek/preview/` for git; static-data generation copies that preview into `web/public/data`.

## Septuagint Hebrew equivalents

MACULA Hebrew Linguistic Datasets, available at https://github.com/Clear-Bible/macula-hebrew/ (Clear Bible / Biblica, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

Rebuild the static Greek release's `lxx.json` from the repository root.

```sh
curl -fL https://media.githubusercontent.com/media/Clear-Bible/macula-hebrew/47db250bd55d0d8577f2a94fba114ef16c35b23c/WLC/tsv/macula-hebrew.tsv -o /tmp/macula-hebrew.tsv
python3 -m scripts.greek.lxx /tmp/macula-hebrew.tsv
```

The generator checks SHA-256 `965cb0599beed2fe31283b615bcc3691` + `78141c0e718a66d97518d94309cfc124`. Keep the TSV outside the repository.

Davar counts each listed Greek Strong number per aligned Hebrew token. It resolves augmented Hebrew numbers by consonants, maps known particles to Davar prefixes, drops unmatched affixes and keeps spelling variants. Each Greek family retains up to five Hebrew entries ordered by frequency, then numeric ID, then particle ID.

The mapping pairs these counts with Davar's Hebrew lemmas, transliterations and prefix meanings. Short glosses come from [Davar's adapted UBS Dictionary of Biblical Hebrew](../../docs/interlinear-source-licenses.md) © United Bible Societies, 2023. The adaptation with glosses is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
