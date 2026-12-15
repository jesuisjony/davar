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

The Python interface accepts generation and selection providers independently. The OpenRouter adapter takes an injected transport and a pinned revision. The offline tests simulate transient service responses. No production provider transport is configured. Do not send licensed evidence externally without clearance. A named human review must match the exact packet and candidate. The pilot cannot publish because required witnesses and publication rights remain unresolved. The CLI never records an approval on its own.
