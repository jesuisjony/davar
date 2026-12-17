# Romans evidence pilot

Run `python3 scripts/romans_evidence.py` at the Davar checkout root. Compare stdout with [the pinned fixture](../tests/fixtures/translation/romans.json). The command reads tracked sources only. It neither contacts a provider nor makes translation, review or publication decisions.

## Inspect the alignment

Start at Romans 6:14. Follow the phrase to the final two Greek word references, then the final token to the lexical concept G5485. Follow the verse to the Spanish baseline and the study. These are verse-level links. They do not imply equivalence between any particular Spanish and Greek word. The builder checks passage identities because the Greek verses are not stored in numeric order.

A packet has a schema revision, passage, source registry, units, evidence records and unavailable inputs. A source has a repository-relative path and SHA-256 content version. External records also pin the repository and commit. A unit has an ID, kind and ordered members. A record identifies its class, source registry entry, exact locator, context, origin and list of unit IDs. Several units can share one record and a unit can have several records. Inspect each source at its pinned version before reusing a locator. Changes to a local source require an explicit fixture review.

Origin distinguishes authored, imported, inferred, generated and reviewed information. Here all evidence is imported. Span membership is an editorial grouping in the fixture. No target-language wording or meaning is inferred from it.

| Class | Evidence and limitations |
| --- | --- |
| SOURCE_TEXT | The SBLGNT preview supplies token references, lemmas, morphology and lexical identities. The chapter revision and byte digest identify the edition. |
| LEXICAL_DATA | The matching preview lexicon entry points to canonical definitions by language. A custom definition needs its own provenance. No custom mapping is asserted. |
| EXISTING_TRANSLATION | TTH supplies a Spanish baseline. TS2009 has a book map and a restricted delivery connector. Its text is unavailable in this public checkout. |
| ANCIENT_TEXTUAL_WITNESS | No verified LXX witness alignment is available for this passage. An ancient reading belongs in a separate record, never in the modern baseline. |
| COMMENTARY_TEACHING | The pinned Shaul article at the recorded line explicitly references this passage. The article is a study, not a transcript. Davar has Eric material under `data/dict/raw/tcysite/eric` and a Shaul article importer in `api/src/jobs/build-shaul-articles.ts`. No exact Eric or Natanael transcript alignment was verified. Synthetic API fixtures are excluded. |
| AI_GENERATED_CANDIDATE | Reserved for a later stage. Prohibited in input records. |
| HUMAN_REVIEWED_DECISION | Reserved for the review log. Prohibited in input records. |

For the external study, inspect [the exact paragraph](https://github.com/jesuisjony/shaul/blob/8a570a23414ff3bea0d566f291e6c9dbb8f415c9/content/besorah/romanos_6_union_con_el_Mesias_muerte_al_pecado_vida_nueva.md#L75) and its surrounding section. Recompute the digest from the raw file at that commit. The offline builder carries that verified reference without downloading content. A transcript would require separate source, speaker and segment identifiers. A study cannot replace the source-language token or dictionary entry when interpretations disagree.

## Offline review

Run `python3 -m scripts.translation_review <new-output-directory>` from the checkout root. The command uses synthetic Spanish placeholder wording only. It saves the evidence packet, validated requests and responses, and separate review tasks for verse text and lexical definition. Rerun with the same directory to reuse completed stages. Use a fresh directory for an independent attempt. Corrupt records stop automatic reuse. Keep those records for inspection.

The Python interface accepts generation and selection providers independently. The OpenRouter adapter takes an injected transport and a pinned revision. The offline tests simulate transient service responses. The Romans command has no live transport. Do not send licensed evidence externally without clearance. A named human review must match the exact packet and candidate. The pilot cannot publish because required witnesses and publication rights remain unresolved. The CLI never records an approval on its own.

## Synthetic gateway check

The [Dec 17 provider decision](https://github.com/jesuisjony/binah/blob/main/fleet/DECISIONS.md#provider17) clears OpenRouter for this synthetic task only. Set `DAVAR_REVIEW_PROVIDER` to `openrouter-synthetic` and bind the Codex Vault secret to `OPENROUTER_API_KEY` at runtime. No other provider mode can open the network. A missing or invalid binding disables remote calls. Remove the opt-in to stop new requests. Keep it out of shell history, files, CI and logs. Use a private, trusted directory outside the checkout for each experiment. Running the following command can incur charges.

```sh
python3 -m scripts.translation_smoke /path/to/private/run --live-synthetic
```

Only the fixed notebook sentence is in scope. The script requests Claude Haiku 4.5 (20251001) and independently asks GPT-4.1 mini (2025-04-14) to select, reject or defer. It checks the dated slugs against the OpenRouter catalog, including the mapping when the response uses a shorter ID. The route requests zero data retention, denies data collection and fallback, disables redirects and limits each completion to 256 tokens. Do not relax these constraints when no compatible endpoint is available. Confirm the account terms and pinned model access before an authorized paid trial. A routing request alone cannot attest to operator retention practices.

The generator receives the fixed sentence, instructions and synthetic output identifiers. The assessor receives the fixed sentence, instructions, generated candidate text and a single local alias. The workflow restores the selected candidate digest locally only after validating that alias. The provider never needs local provenance hashes, evidence packets, source editions, commentary, translations, lexical records, reviewer identities, decisions or publication records. Use only a private directory under your control, never imported cache files. The usage digest identifies the local adapter request before minimization. Changes to the reviewed fixture, model snapshots, allowed fields or retention terms invalidate clearance. Corpus transfer and publication remain disabled.

Inspect `runs/` for validated requests and responses and `synthetic/` for the unpublished outcome. Compare candidate and decision digests on replay. Cached stages require no key. Simulated tests use a separate directory. Changing the workflow, code, prompt, model or source invalidates reuse. A new directory creates a fresh, potentially different sample. Use one writer per directory. Interrupted calls without a persisted response may be billed again. Inspect usage before retrying an ambiguous failure.

Each file under `usage/` describes one attempted stage, including retries. Group by request digest, sum reported cost (USD) and token counts, and report missing values separately. Latency includes catalog lookup. HTTP 429 and 5xx allow two retries with one and two second waits. Other errors stop the job. Keep failed attempts for audit. A selection measures format compliance only. It cannot approve or publish a translation.

Before adding a live corpus route, record external-processing rights for each exact source and field, preregister the comparison and obtain budget approval. Keep human decisions bound to the original evidence and candidate digests. The offline review API appends each decision, including rejections, without changing source or release state.

### Verifying decisions before review

Evaluated offline queue rows carry both the decision digest and the evaluator request digest. Human review checks the saved decision against the original evidence, field, candidate, options and result. A missing or changed evaluator record blocks review. Earlier evaluated rows without the request digest must stay archived. Replay the offline fixture in a fresh directory before reviewing it. A new script revision changes request identities, so do not rerun a paid job to migrate a queue. Candidate-only human selection remains available when evaluation was deliberately omitted.
