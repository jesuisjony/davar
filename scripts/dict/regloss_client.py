import json
import os
from decimal import Decimal
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen

MODELS = ("google/gemini-2.5-flash-lite", "qwen/qwen3.5-flash-02-23", "qwen/qwen3.8-flash")
SCHEMA = {
    "type": "object",
    "properties": {"index": {"type": "integer"}, "fr": {"type": "string"}, "es": {"type": "string"}},
    "required": ["index", "fr", "es"],
    "additionalProperties": False,
}


BATCH_SCHEMA = {
    "type": "object",
    "properties": {
        "glosses": {
            "type": "array",
            "items": {
                **SCHEMA,
                "properties": {"ref": {"type": "string"}, **SCHEMA["properties"]},
                "required": ["ref", *SCHEMA["required"]],
            },
        },
    },
    "required": ["glosses"],
    "additionalProperties": False,
}


def save_ledger(path, spent, reserved):
    with NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as file:
        json.dump({"spent": str(spent), "reserved": str(reserved)}, file)
        file.flush()
        os.fsync(file.fileno())
    os.replace(file.name, path)


def complete(model: str, messages: list, ledger: Path, batch_size: int = 0) -> str:
    if model not in MODELS:
        raise ValueError("Unknown re-gloss model")
    if ledger.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        raise ValueError("Keep the private usage ledger outside the repository")
    key = os.environ["OPENROUTER_API_KEY"]
    budget = Decimal(os.environ["OPENROUTER_BUDGET_USD"])
    state = json.loads(ledger.read_bytes()) if ledger.exists() else {"spent": "0", "reserved": "0"}
    spent, reserved = Decimal(state["spent"]), Decimal(state["reserved"])
    if not all(value.is_finite() and value >= 0 for value in (budget, spent, reserved)):
        raise ValueError("Invalid budget or usage ledger")
    max_tokens = 512 + 80 * batch_size
    schema = BATCH_SCHEMA if batch_size else SCHEMA
    body = json.dumps({
        "model": model,
        "messages": messages,
        "temperature": 0,
        **({"reasoning": {"enabled": False}} if model.startswith("qwen/") else {}),
        "max_tokens": max_tokens,
        "provider": {"require_parameters": True, "max_price": {"prompt": 1, "completion": 1}},
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "gloss", "strict": True, "schema": schema},
        },
    }).encode()
    allowance = Decimal(len(body) + 2048 + max_tokens) / 1_000_000
    if spent + reserved + allowance >= budget:
        raise RuntimeError("OpenRouter budget exhausted")
    request = Request("https://openrouter.ai/api/v1/chat/completions", body, {"Content-Type": "application/json"})
    request.add_unredirected_header("Authorization", f"Bearer {key}")
    save_ledger(ledger, spent, reserved + allowance)
    with urlopen(request, timeout=90) as response:
        result = json.load(response, parse_float=Decimal)
    cost = result.get("usage", {}).get("cost")
    if type(cost) not in (Decimal, int) or not Decimal(cost).is_finite() or cost < 0:
        raise RuntimeError("Missing or invalid OpenRouter usage cost")
    save_ledger(ledger, spent + cost, reserved)
    if cost > allowance:
        raise RuntimeError("OpenRouter charge exceeded the reservation")
    return result["choices"][0]["message"]["content"]
