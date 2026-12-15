# ADR 0016 · Evidence-grounded translation and review

Proposed for review in #187. Applies to Tanaj and Besorah. No existing publication changes status when this design is adopted.

## Decision

Each stage consumes immutable, content-addressed inputs. Each output names the exact input revisions it used. A workflow can reuse a translation, ask a model for alternatives, or stop for a reviewer. It must preserve independent evidence even when the preferred rendering changes.

1. Assemble the evidence packet in #198. Identify the source edition, passage, token spans and lexical entries first. Store explicit links between spans, including many-to-many and disputed links. Record missing witnesses. Do not silently match versifications by number.
2. Derive a candidate list for each target locale and field. TTH can supply a baseline or an authored candidate. TS2009 supplies a comparison. LXX supplies ancient witness evidence where applicable. Preserve any rights restrictions by reference. Eric, Natanael and Shaul teaching records require the surrounding passage or transcript span and its provenance. Commentary cannot establish or overwrite a lemma.
3. If the packet lacks a usable rendering, optionally request a new candidate. Record generated wording separately. A translation and its definition are independent artifacts. Accepting one never approves the other.
4. Validate schema, passage identity, required Strong or registered custom identities, lexical coverage, locale completeness, reference integrity and source revisions in code. Reject invalid artifacts before evaluation. Missing evidence creates a review task with the missing reference.
5. Optionally ask JEV to select from the supplied candidate identifiers, reject all, classify lexical support or terminology consistency, or request review. Its output vocabulary is closed. Out-of-set answers, weak support, unresolved alignments, disagreement and provider errors go to review. A reviewer can bypass model selection. Neither generation nor JEV grants publication rights.
6. Require named human review for every release. Route contested theology, ambiguous lexical decisions and conflicting witnesses to a specialist. Edits produce new candidates. An approval applies only to the reviewed digest. Recheck all dependencies and rights at publication and append the release record atomically. Keep prior releases available for rollback.

## Typed interchange contract

The pipeline must validate serialized records at runtime. Each identifier resolves within the pinned packet or its manifest. The category-specific fields below are required in addition to the common provenance.

```ts
type Ref = string
type Provenance = {
  source: Ref
  revision: string
  digest: string
  locator: string
  context: Ref[]
  origin: "authored" | "imported" | "generated" | "inferred" | "reviewed"
  rights: Ref
}
type Unit = {
  id: Ref
  kind: "token" | "phrase" | "verse" | "concept"
  passage: Ref
  members: Ref[]
}
type Evidence = { id: Ref, units: Ref[], provenance: Provenance } & (
  | { kind: "SOURCE_TEXT", edition: Ref, tokens: Ref[], lemmas: Ref[], morphology: Ref[] }
  | { kind: "LEXICAL_DATA", identity: Ref, definitions: Ref[] }
  | { kind: "EXISTING_TRANSLATION", locale: string, role: "baseline" | "comparison", rendering: Ref }
  | { kind: "ANCIENT_TEXTUAL_WITNESS", witness: Ref, reading: Ref }
  | { kind: "COMMENTARY_TEACHING", speaker: Ref, work: Ref, segment: Ref }
)
type Run = {
  provider: string, modelRevision: string, parametersDigest: string
  promptDigest: string, schemaRevision: string, inputDigest: string, responseDigest: string
}
type Candidate = { id: Ref, unit: Ref, locale: string, field: "text" | "definition", evidence: Ref[] } & (
  | { kind: "EXISTING_TRANSLATION", record: Ref }
  | { kind: "AI_GENERATED_CANDIDATE", text: string, run: Run }
  | { kind: "HUMAN_EDIT", text: string, editor: Ref, parent: Ref }
)
type Decision = { options: Ref[], evidence: Ref[], run: Run } & (
  | { action: "select", candidate: Ref }
  | { action: "reject_all" | "review", reason: string }
  | { action: "classify", property: "lexical_support" | "terminology", value: "supported" | "conflict" | "unknown" }
)
type Review =
  | { state: "draft" | "queued", reason: string }
  | { kind: "HUMAN_REVIEWED_DECISION", state: "approved" | "rejected",
      candidateDigest: string, evidenceDigest: string, reviewer: Ref, rationale: string, reviewedAt: string }
type Publication =
  | { state: "unpublished" }
  | { state: "published", approvedReview: Ref, validationDigest: string, release: Ref }
```

## Reproducibility and failure handling

Use separate generation and structured-decision interfaces. Start with OpenRouter adapters and deterministic offline fixtures. Reject moving aliases without a resolved snapshot. Keep transport details outside domain records. Pin each model revision, input order, normalization, prompts, schema, code, sampling settings and source digests. Cache validated responses under the complete request digest. Replay the recorded response for byte-identical reproduction. A fresh provider call can differ and must produce a separate attempt. Retry only transient failures, resume completed stages by digest and quarantine malformed or stale outputs. Never overwrite a reviewed record or surface provider authentication data.

## Pilot protocol and decision gates

Pre-register passages, baselines, terminology glossary, blinded rubric, reviewer roles and resource budget before generation. Include ambiguous and straightforward passages. Compare unchanged imported text, human edits and generated alternatives on the same passages. Retain disagreements and reasons for exclusions.

| Measure | Evidence and comparison |
| --- | --- |
| Adequacy | Independent blinded ratings and adjudicated meaning errors by passage |
| Terminology | Glossary matches and documented exceptions per eligible occurrence |
| Lexical and definition preservation | Independently verified alignments, missing identities and altered senses by field |
| Review effort | Active reviewer time, edits and escalation rate per accepted unit |
| Latency and cost | Stage duration, provider usage and retries per reviewed unit, separating cached and fresh runs |
| Reproducibility | Replay digest matches, invalidations and unresolved dependencies |

Stop the pilot on missing provenance, unreviewed publication, unreproducible replay or unresolved critical meaning errors. Advance only if reviewers sign off on adequacy, terminology and lexical preservation against the preregistered baseline, resource use meets the approved budget and all disagreements have dispositions. Inconclusive evidence requires another pilot. Log the decision and its artifact references before each transition.

#188 implements the pipeline against #198. Romans (#193) establishes feasibility. The Peter letters (#191) test transfer across books. John in Brazilian Portuguese (#190) tests locale behavior. Generalization (#192) requires all three reports and tracked remediation of their findings.
