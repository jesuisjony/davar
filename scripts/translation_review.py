"""Run the offline Romans review pilot with immutable artifacts."""
import hashlib
import json
import os
from dataclasses import dataclass
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import sleep
from typing import Callable, Protocol, Literal, TypedDict

from scripts.romans_evidence import ROOT, pilot


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def digest(value):
    return hashlib.sha256(encode(value)).hexdigest()


def store(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent) as temp:
        temp.write(encode(value))
        temp.flush()
        os.fsync(temp.fileno())
        try:
            os.link(temp.name, path)
        except FileExistsError:
            if path.read_bytes() != encode(value):
                raise ValueError("immutable artifact conflict")


def evidence(packet):
    fixture = json.loads((ROOT / "tests/fixtures/translation/romans.json").read_text())
    if packet != fixture or packet != pilot():
        raise ValueError("source identity, references or evidence revision changed")
    return digest(packet)


class RetryLater(Exception):
    pass


class Generator(Protocol):
    revision: str
    def generate(self, request: dict) -> dict: ...


class Evaluator(Protocol):
    revision: str
    def decide(self, request: dict) -> dict: ...


@dataclass(frozen=True)
class OpenRouter:
    snapshots = ("anthropic/claude-4.5-haiku-20251001", "openai/gpt-4.1-mini-2025-04-14")
    revision: str
    transport: Callable[[dict], tuple[int, dict]]

    def __post_init__(self):
        if self.revision not in self.snapshots and self.revision != "fixture@revision":
            raise ValueError("unknown model snapshot")

    def _call(self, request):
        payload = {"model": self.revision, "max_tokens": 256, "temperature": 0,
                   "provider": {"data_collection": "deny", "require_parameters": True},
                   "response_format": {"type": "json_object"},
                   "messages": [{"role": "user", "content": encode(request).decode()}]}
        status, response = self.transport(payload)
        if status == 429 or 500 <= status < 600:
            raise RetryLater
        if status != 200 or not isinstance(response, dict) or response.get("model") != self.revision:
            raise ValueError("provider identity or response rejected")
        return json.loads(response["choices"][0]["message"]["content"])

    generate = _call
    decide = _call


class Fixture:
    revision = "offline/romans@fixture-v1"

    def generate(self, request):
        return {"passage": request["passage"], "locale": "es", "field": request["field"],
                "text": "Ejemplo de revisión sin publicar", "kind": "AI_GENERATED_CANDIDATE"}

    def decide(self, request):
        return {"action": "select", "candidate": request["options"][0], "support": "supported"}


def validate(request, value):
    if not isinstance(value, dict):
        raise ValueError("expected an object")
    if request["stage"] == "generate":
        expected = {k: request[k] for k in ("passage", "locale", "field")}
        text = value.get("text")
        if not isinstance(text, str) or not text.strip() or value != {
            **expected, "text": text, "kind": "AI_GENERATED_CANDIDATE"
        }:
            raise ValueError("invalid candidate")
    elif value.get("action") == "select":
        if (set(value) != {"action", "candidate", "support"} or
                value["candidate"] not in request["options"] or value["support"] not in ("supported", "weak")):
            raise ValueError("invalid selection")
    elif (set(value) != {"action", "reason"} or value["action"] not in ("review", "reject_all")
          or not isinstance(value["reason"], str) or not value["reason"].strip()):
        raise ValueError("invalid decision")


def invoke(root, provider, request, wait):
    revision = provider.revision
    if not revision.strip() or revision.lower().endswith(("latest", "auto", "free")):
        raise ValueError("provide a pinned model revision")
    request = {**request, "revision": revision, "adapter": type(provider).__name__,
               "code": hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
    identity = digest(request)
    path = root / "runs" / (identity + ".json")
    if path.exists():
        record = json.loads(path.read_bytes())
        if (set(record) != {"request", "response", "responseDigest"} or record["request"] != request
                or digest(record["response"]) != record["responseDigest"]):
            raise ValueError("stale run")
        validate(request, record["response"])
        return record
    for attempt in range(3):
        try:
            operation = provider.generate if request["stage"] == "generate" else provider.decide
            response = operation(json.loads(encode(request)))
            break
        except RetryLater:
            if attempt == 2:
                raise
            wait(2 ** attempt)
    validate(request, response)
    record = {"request": request, "responseDigest": digest(response), "response": response}
    store(path, record)
    return record


def run(root: Path, packet: dict, generator: Generator | None = None,
        evaluator: Evaluator | None = None, wait=sleep):
    source = evidence(packet)
    store(root / "evidence" / (source + ".json"), packet)
    results = []
    for field, unit in (("text", "verse"), ("definition", "concept")):
        common = {"schema": "review/v1", "evidenceDigest": source, "locale": "es",
                  "field": field, "unit": unit, "passage": packet["passage"]}
        result = {**common, "state": "queued", "missing": packet["unavailable"], "publication": "unpublished"}
        try:
            if generator:
                candidate = invoke(root, generator, {**common, "stage": "generate",
                    "prompt": "Return JSON with passage, locale, field, kind AI_GENERATED_CANDIDATE and text.",
                    "records": [r for r in packet["records"] if unit in r["units"]]}, wait)
                result["candidate"] = digest(candidate)
                result["requestDigest"] = digest(candidate["request"])
                if evaluator:
                    decision = invoke(root, evaluator, {**common, "stage": "decide",
                        "prompt": "Select one supplied candidate with support supported or weak, or review or reject_all with reason. Return JSON.",
                        "options": [digest(candidate)], "candidate": candidate["response"],
                        "records": candidate["request"]["records"]}, wait)
                    result["decision"] = digest(decision)
                    result["decisionRequestDigest"] = digest(decision["request"])
                    choice = decision["response"]
                    result["reason"] = choice.get("support", choice["action"])
                else:
                    result["reason"] = "human selection required"
            else:
                result["reason"] = "baseline review required"
        except (ValueError, KeyError, IndexError, TypeError, RetryLater, OSError):
            result["reason"] = "unverified stage"
        store(root / "queue" / (digest(result) + ".json"), result)
        results.append(result)
    return results


class Review(TypedDict):
    candidate: str
    evidenceDigest: str
    reviewer: str
    rationale: str
    reviewedAt: str
    state: Literal["approved", "rejected"]


def record_review(root: Path, row: dict, review: Review):
    if (set(review) != set(Review.__annotations__) or
            not all(isinstance(v, str) and v.strip() for v in review.values()) or
            review["state"] not in ("approved", "rejected") or
            row.get("reason") == "unverified stage" or row["state"] != "queued" or
            review["candidate"] != row.get("candidate") or
            review["evidenceDigest"] != row.get("evidenceDigest") or
            evidence(pilot()) != review["evidenceDigest"]):
        raise ValueError("review does not match the evidence and candidate")
    if (root / "queue" / (digest(row) + ".json")).read_bytes() != encode(row):
        raise ValueError("queue changed")
    if (root / "evidence" / (review["evidenceDigest"] + ".json")).read_bytes() != encode(pilot()):
        raise ValueError("archived evidence changed")
    identity = row["requestDigest"]
    if len(identity) != 64 or not all(c in "0123456789abcdef" for c in identity):
        raise ValueError("invalid digest")
    item = json.loads((root / "runs" / (identity + ".json")).read_bytes())
    if (digest(item) != review["candidate"] or digest(item["request"]) != identity
            or item["request"]["stage"] != "generate"
            or any(item["request"][k] != row[k] for k in
                   ("schema", "evidenceDigest", "locale", "field", "unit", "passage"))):
        raise ValueError("candidate unavailable")
    validate(item["request"], item["response"])
    if "decision" in row or "decisionRequestDigest" in row:
        decision_id = row.get("decisionRequestDigest")
        if not isinstance(decision_id, str) or len(decision_id) != 64 or not all(
                c in "0123456789abcdef" for c in decision_id):
            raise ValueError("invalid evaluator request digest")
        try:
            decision = json.loads((root / "runs" / (decision_id + ".json")).read_bytes())
        except (OSError, ValueError) as exc:
            raise ValueError("evaluator record unavailable") from exc
        if digest(decision) != row.get("decision"):
            raise ValueError("evaluator record changed")
        request = decision["request"]
        answer = decision["response"]
        if (digest(request) != decision_id or digest(answer) != decision["responseDigest"]
                or request["stage"] != "decide" or request["options"] != [review["candidate"]]
                or request["candidate"] != item["response"]
                or any(request[k] != item["request"][k] for k in
                       ("schema", "evidenceDigest", "locale", "field", "unit", "passage", "records"))
                or row["reason"] != answer.get("support", answer["action"])):
            raise ValueError("evaluator record mismatch")
        validate(request, answer)
    elif row["reason"] != "human selection required":
        raise ValueError("missing evaluator provenance")
    reviewed = {**row, "state": "reviewed" if review["state"] == "approved" else "rejected",
                "humanReview": review, "publication": "unpublished"}
    store(root / "reviews" / (digest(reviewed) + ".json"), reviewed)
    return reviewed


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    print(encode(run(args.directory, pilot(), Fixture(), Fixture())).decode())
