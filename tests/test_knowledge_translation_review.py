import json
import pytest
from scripts.translation_review import Fixture, OpenRouter, evidence, pilot, run


def test_offline_resume_does_not_reinvoke_or_publish(tmp_path, monkeypatch):
    fixture = Fixture()
    rows = run(tmp_path, pilot(), fixture, fixture)
    assert {row["field"] for row in rows} == {"text", "definition"}
    assert len({row["candidate"] for row in rows}) == 2
    assert all(row["state"] == "queued" and row["publication"] == "unpublished" for row in rows)
    monkeypatch.setattr(fixture, "generate", lambda _: pytest.fail("unexpected repeat"))
    monkeypatch.setattr(fixture, "decide", lambda _: pytest.fail("unexpected repeat"))
    assert run(tmp_path, pilot(), fixture, fixture) == rows
    assert len(list((tmp_path / "runs").glob("*.json"))) == 4


def test_stale_dependency_and_malformed_selection_fail_closed(tmp_path):
    packet = pilot()
    packet["records"][0]["tokens"][0].pop("strong")
    with pytest.raises(ValueError):
        evidence(packet)
    packet = pilot()
    packet["passage"] = "other"
    with pytest.raises(ValueError):
        evidence(packet)
    class Invalid(Fixture):
        def decide(self, request):
            return {"action": "select", "candidate": "foreign", "support": "supported"}
    rows = run(tmp_path, pilot(), Fixture(), Invalid())
    assert all(row["reason"] == "unverified stage" for row in rows)
    assert len(list((tmp_path / "runs").glob("*.json"))) == 2


@pytest.mark.parametrize("invalid", [None, [], "error"])
def test_non_object_provider_envelope_queues_both_fields(tmp_path, invalid):
    adapter = OpenRouter("fixture@revision", lambda _: (200, invalid))
    rows = run(tmp_path, pilot(), adapter)
    assert {row["field"] for row in rows} == {"text", "definition"}
    assert all(row["state"] == "queued" and row["reason"] == "unverified stage"
               and row["publication"] == "unpublished" for row in rows)
    assert len(list((tmp_path / "queue").glob("*.json"))) == 2
    assert not (tmp_path / "runs").exists()
    assert all("candidate" in row for row in run(tmp_path, pilot(), Fixture()))


def test_adapter_resume_and_retry(tmp_path):
    waits = []
    calls = []
    def send(payload):
        calls.append(payload)
        if len(calls) == 1:
            return 429, {}
        request = json.loads(payload["messages"][0]["content"])
        output = Fixture().generate(request)
        return 200, {"model": payload["model"], "choices": [{"message": {"content": json.dumps(output)}}]}
    adapter = OpenRouter("fixture@revision", send)
    first = run(tmp_path, pilot(), adapter, wait=waits.append)
    assert waits == [1] and len(calls) == 3
    assert run(tmp_path, pilot(), adapter) == first and len(calls) == 3
    record = next((tmp_path / "runs").glob("*.json"))
    record.write_text("{}")
    assert any(row["reason"] == "unverified stage" for row in run(tmp_path, pilot(), adapter))


def test_human_review_is_bound_to_one_field_and_cannot_publish(tmp_path):
    from scripts.translation_review import record_review
    text, definition = run(tmp_path, pilot(), Fixture())
    review = dict(candidate=text["candidate"], evidenceDigest=text["evidenceDigest"], reviewer="fixture",
                  rationale="test only", reviewedAt="2026-01-01T00:00:00Z", state="approved")
    approved = record_review(tmp_path, text, review)
    assert approved["state"] == "reviewed" and approved["publication"] == "unpublished"
    assert record_review(tmp_path, text, {**review, "state": "rejected"})["state"] == "rejected"
    with pytest.raises(ValueError):
        record_review(tmp_path, definition, review)
    with pytest.raises(ValueError):
        record_review(tmp_path, text, {**review, "reviewer": ""})


def test_synthetic_interrupted_evaluation_and_replay(tmp_path):
    from scripts.translation_smoke import smoke, CLAUDE, GPT, SOURCE
    calls = []

    def send(payload):
        model = payload["model"]
        calls.append(model)
        request = json.loads(payload["messages"][0]["content"])
        assert request["source"] == SOURCE
        assert "records" not in request and "Rom.6.14" not in str(payload)
        assert payload["provider"]["data_collection"] == "deny"
        if len(calls) == 2:
            return 401, {"error": "sensitive"}
        operation = Fixture().generate if model == CLAUDE else Fixture().decide
        return 200, {"model": model, "usage": {"cost": 0.001, "private": "sensitive"},
                     "choices": [{"message": {"content": json.dumps(operation(request))}}]}

    with pytest.raises(ValueError):
        smoke(tmp_path, send)
    first = smoke(tmp_path, send)
    replay = smoke(tmp_path, send)
    assert calls == [CLAUDE, GPT, GPT]
    assert first["publication"] == "unpublished"
    assert first["attempts"][0]["cost"] == 0.001
    assert {**first, "attempts": []} == replay
    assert len(list((tmp_path / "simulation" / "usage").glob("*.json"))) == 3
    assert all("sensitive" not in path.read_text() for path in tmp_path.rglob("*.json"))


def test_synthetic_wrong_model_and_rate_limit(tmp_path):
    from scripts.translation_smoke import smoke
    from scripts.translation_review import RetryLater
    waits = []
    with pytest.raises(RetryLater):
        smoke(tmp_path, lambda _: (429, {}), waits.append)
    assert waits == [1, 2]
    with pytest.raises(ValueError):
        smoke(tmp_path, lambda _: (200, {"model": "auto"}))
    assert not (tmp_path / "simulation" / "runs").exists()


def test_review_rechecks_archived_evidence(tmp_path):
    from scripts.translation_review import record_review
    row = run(tmp_path, pilot(), Fixture())[0]
    next((tmp_path / "evidence").glob("*.json")).write_text("{}")
    with pytest.raises(ValueError):
        record_review(tmp_path, row, dict(candidate=row["candidate"], evidenceDigest=row["evidenceDigest"],
                      reviewer="fixture", rationale="test", reviewedAt="2026-01-01T00:00:00Z", state="approved"))


def test_live_boundary_and_catalog(tmp_path, monkeypatch):
    from scripts.translation_smoke import CLAUDE, post, resolve
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    with pytest.raises(ValueError, match="synthetic input required"):
        post({"messages": [{"content": json.dumps(pilot())}], "model": CLAUDE})
    with pytest.raises(ValueError):
        OpenRouter("anthropic/claude-haiku-4.5", post)
    entry = {"id": "anthropic/claude-haiku-4.5", "canonical_slug": CLAUDE}
    assert resolve(CLAUDE, entry["id"], [entry]) == CLAUDE
    for catalog in ([], [entry, entry], [{**entry, "canonical_slug": "other"}]):
        with pytest.raises(ValueError):
            resolve(CLAUDE, entry["id"], catalog)


def test_gateway_replay_without_binding(tmp_path, monkeypatch):
    from io import BytesIO
    from scripts import translation_smoke as gateway

    class Response(BytesIO):
        status = 200

    class Gateway:
        def open(self, request, timeout):
            if isinstance(request, str):
                return Response(json.dumps({"data": [
                    {"id": "short", "canonical_slug": gateway.CLAUDE},
                    {"id": "other", "canonical_slug": gateway.GPT}
                ]}).encode())
            assert request.full_url == "https://openrouter.ai/api/v1/chat/completions"
            assert request.has_header("Authorization")
            payload = json.loads(request.data)
            task = json.loads(payload["messages"][0]["content"])
            generate = task["stage"] == "generate"
            assert payload["provider"] == {
                "data_collection": "deny", "require_parameters": True,
                "allow_fallbacks": False, "zdr": True,
            }
            assert task["source"] == gateway.SOURCE
            if generate:
                assert set(task) == {"stage", "source", "prompt", "passage", "locale", "field"}
            else:
                assert set(task) == {"stage", "source", "prompt", "candidate", "options"}
                assert task["options"] == ["A"]
                assert task["candidate"] == "Ejemplo de revisión sin publicar"
            output = Fixture().generate(task) if generate else Fixture().decide(task)
            return Response(json.dumps({"model": "short" if generate else "other",
                "choices": [{"message": {"content": json.dumps(output)}}]}).encode())

    monkeypatch.setattr(gateway, "build_opener", lambda handler: Gateway())
    monkeypatch.setenv("OPENROUTER_API_KEY", "synthetic-test-binding")
    monkeypatch.setenv("DAVAR_REVIEW_PROVIDER", "openrouter-synthetic")
    first = gateway.smoke(tmp_path)
    monkeypatch.delenv("OPENROUTER_API_KEY")
    monkeypatch.delenv("DAVAR_REVIEW_PROVIDER")
    assert first["outcome"] == "select"
    assert gateway.smoke(tmp_path) == {**first, "attempts": []}
    assert all("synthetic-test-binding" not in path.read_text() for path in tmp_path.rglob("*.json"))


def test_synthetic_gateway_rejects_extra_data_before_authentication(tmp_path, monkeypatch):
    from scripts import translation_smoke as gateway

    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    def transport(payload):
        with pytest.raises(ValueError, match="binding unavailable"):
            gateway.post(payload)
        task = json.loads(payload["messages"][0]["content"])
        for altered in (dict(task, extra="unapproved"), dict(task, prompt="unapproved")):
            with pytest.raises(ValueError, match="synthetic input required"):
                gateway.post(dict(payload, messages=[dict(role="user", content=gateway.encode(altered).decode())]))
        with pytest.raises(ValueError, match="synthetic input required"):
            gateway.post(dict(payload, provider={}))
        response = Fixture().generate(task) if task["stage"] == "generate" else Fixture().decide(task)
        return 200, {"model": payload["model"], "choices": [{"message": {"content": json.dumps(response)}}]}

    gateway.smoke(tmp_path, send=transport)


def test_review_binds_saved_evaluation_to_candidate(tmp_path):
    from scripts.translation_review import record_review, digest, store

    row, other = run(tmp_path, pilot(), Fixture(), Fixture())
    review = dict(candidate=row["candidate"], evidenceDigest=row["evidenceDigest"],
                  reviewer="fixture", rationale="test only",
                  reviewedAt="2026-01-01T00:00:00Z", state="rejected")
    assert record_review(tmp_path, row, review)["publication"] == "unpublished"
    changed = dict(row, decisionRequestDigest=other["decisionRequestDigest"], decision=other["decision"])
    store(tmp_path / "queue" / (digest(changed) + ".json"), changed)
    with pytest.raises(ValueError, match="evaluator record mismatch"):
        record_review(tmp_path, changed, review)
    path = tmp_path / "runs" / (row["decisionRequestDigest"] + ".json")
    path.write_text("{}")
    with pytest.raises(ValueError, match="evaluator record changed"):
        record_review(tmp_path, row, review)
    path.unlink()
    with pytest.raises(ValueError, match="evaluator record unavailable"):
        record_review(tmp_path, row, review)


@pytest.mark.parametrize("provider,key", [
    (None, "mock"), ("openrouter", "mock"), ("openrouter-synthetic", None),
    ("openrouter-synthetic", " "), ("openrouter-synthetic", "mock\nother"),
])
def test_review_egress_requires_explicit_clearance(tmp_path, monkeypatch, provider, key):
    from scripts import translation_smoke as gateway

    for name, value in (("OPENROUTER_API_KEY", key), ("DAVAR_REVIEW_PROVIDER", provider)):
        if value is None:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)
    monkeypatch.setattr(gateway, "build_opener", lambda *_: pytest.fail("unexpected network"))
    with pytest.raises(ValueError, match="binding unavailable"):
        gateway.smoke(tmp_path)
    assert not (tmp_path / "runs").exists()
