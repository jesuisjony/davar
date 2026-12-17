# Private translation pilot reports

The preparation command accepts only `DAVAR_PILOT_MODE=mock`. An unset variable disables it. It never reads a provider credential, sends a passage, publishes a bundle or changes a source. The Spanish fixture tests plumbing. Its simulated reviewer rejects both fields even when the evaluator returns support.

## Reproduce the inputs

Run from the repository root with a private directory outside Git. Keep all generated records, raters, drafts, source wording, timings and commercial data private.

```sh
umask 077
export DAVAR_PILOT_MODE=mock
work=$(mktemp -d /var/tmp/davar-pilot.XXXXXXXX)
python3 -m scripts.pilot_reports "$work" > "$work/first"
python3 -m scripts.pilot_reports "$work" > "$work/replay"
cmp "$work/first" "$work/replay"
```

The printed digest binds the pinned source edition, raw chapter and lexicon hashes, comparison controls, book templates and simulation. Inspect `simulation/` for separate generation, bounded selection, queue and rejected review artifacts. Reusing a directory with incompatible immutable records fails. Start a fresh directory after any input change. Retain prior manifests and signatures.

Each book JSON lists source references, ordered lexical IDs, unique definition IDs, required handoff, coverage and blank measurements. A blocked row means the run has no approved output for that field. It makes no assertion about other editions. Compound references require manual alignment. Preserve the generated templates and complete copies privately. Missing evidence stays unknown.

## Prepare independent comparisons

For Romans, use the [controls](romans-controls.md) and [preflight](romans-preflight.md). Establish permission and a real baseline for each field first. An imported definition draft cannot serve as an approved answer. Put the following shape into a private JSON file. Replace placeholders with the printed digest and authorized local wording.

```json
{
  "manifest": "<digest>",
  "book": "romans",
  "locale": "es",
  "items": [
    {"passage":"Rom.6.14","field":"text","identity":null,"baseline":"<unchanged TTH>","alternative":"<draft>"},
    {"passage":"Rom.6.15","field":"definition","identity":"G0264","baseline":"<reviewed sense>","alternative":"<draft sense>"}
  ]
}
```

```sh
python3 -m scripts.pilot_reports "$work" --comparisons "$work/input.json"
```

The printed comparison directory holds two independently randomized forms. Give each reviewer only their own form and the cleared source evidence. Keep the order map, provenance and input with the coordinator until both assessments are sealed. An identical batch cannot be reshuffled in place. Retain the provider, model snapshot, prompt version, attribution, rights, candidate digest and source locators for each option in a private ledger keyed by the batch digest and unit. The script checks the unchanged Romans text, target IDs and locale metadata. A human must establish sense, rights and actual language. Never use the fixture wording for quality measurement.

Grade each dimension as adequate, minor issue or critical error. Explain exclusions and ratings and record active minutes. Preserve edits as distinct candidates. An independent adjudicator resolves disagreements and documents reasons before sign-off. Record reviewer identities privately. The forms cannot advance a publication state.

## Complete the reports in order

| Report | Required review before advancing |
| --- | --- |
| Romans ES, #193 and #601 | Compare 6:1, 6:14 and 6:15 with the unchanged baseline. Check the law and grace contrast, rhetorical questions, negation and unsupported theology. Score G0266 and G0264 separately. Record disagreements, critical corrections, terminology exceptions and whether expansion is justified. Hold the rest until independent review and replay are complete. |
| Peter ES, #191 | After a signed Romans decision, use `peter1` and `peter2` separately. Compare definitions, names, quotations, morphology and terminology with the signed baseline. Distinguish book-specific exceptions from workflow defects. Document span decisions explicitly. |
| John pt-BR, #190 | After Peter review, use `john` with a Portuguese reviewer. Check repeated terms, names, punctuation, capitalization, quotations and theological claims. Record web and mobile online and offline parity separately. Missing Portuguese stays unavailable. No ES fallback. |
| Generalization, #192 | Complete `generalization.json` against the three signed findings. Document locale and direction, terminology, rights, correction ownership, outage handling, privacy and rollback for independently versioned text and definition bundles. Keep production on hold until each dependency has an explicit disposition. |

For every book record coverage against its source rows, source and definition gaps, concrete examples, changes from the previous baseline, reviewer effort, measured cost, latency, replay equality, unsupported outputs and unresolved risks. Record whether generation and structured decisions were used or omitted and why. The recommendation starts on hold. A coordinator must verify signatures, replay, rights and resolution of critical errors before changing a private recommendation. Release requires separate explicit human approval.

## External provider access

No setting on this command enables a live request. The separate [synthetic smoke tool](romans-evidence.md#synthetic-gateway-check) requires an explicit `DAVAR_REVIEW_PROVIDER` selection and `OPENROUTER_API_KEY` from an authorized secret binding and outbound access to the OpenRouter model catalog and chat completions endpoints. It accepts synthetic input only. Never use it to transmit corpus material.

A future corpus run requires written transmission clearance per edition and field, named accountable reviewers, approved provider data retention terms, an authorized usage budget and rate policy, access to pinned model revisions, and a separately reviewed transport with a private artifact store. Verify interrupted and resumed requests against the same manifest before relying on provider output. An offline replay supplies no real-provider or publication evidence.
