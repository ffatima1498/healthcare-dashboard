import logging
import os
from datetime import datetime, timezone

import httpx

from .models import Note, Patient
from .schemas import PatientOut, Summary

log = logging.getLogger("api")

SYSTEM_PROMPT = (
    "You write brief clinical chart summaries for staff. Use ONLY the facts provided. "
    "Do not diagnose, speculate, recommend treatment, or add anything not in the record. "
    "Write one short paragraph (at most 120 words) of plain prose in chronological order. "
    "Include the patient's name, age, blood type, conditions and allergies."
)


def _join(items: list[str]) -> str:
    if len(items) <= 2:
        return " and ".join(items)
    return ", ".join(items[:-1]) + f", and {items[-1]}"


def _template_narrative(p: PatientOut, name: str, ordered: list[Note]) -> str:
    parts = [f"{name} is a {p.age}-year-old patient ({p.status}) with blood type {p.blood_type}."]
    parts.append(
        f"Known conditions: {_join(p.conditions)}." if p.conditions else "No chronic conditions are on record."
    )
    parts.append(
        f"Documented allergies: {_join(p.allergies)}." if p.allergies else "No known allergies are on record."
    )
    if ordered:
        first, last = ordered[0], ordered[-1]
        count = "is 1 clinical note" if len(ordered) == 1 else f"are {len(ordered)} clinical notes"
        parts.append(
            f"There {count} on file, from {first.created_at:%b %d, %Y} to {last.created_at:%b %d, %Y}."
        )
        if len(ordered) > 1:
            earlier = "; ".join(n.content.strip().rstrip(".") for n in ordered[:-1][-3:])
            parts.append(f"Earlier course: {earlier}.")
        parts.append(f"Most recent note ({last.created_at:%b %d, %Y}): {last.content.strip()}")
    else:
        parts.append("No clinical notes have been recorded yet.")
    return " ".join(parts)


def _call_llm(record: str) -> str:
    """Ask the Anthropic Messages API for a narrative. Only used when ANTHROPIC_API_KEY is set."""
    res = httpx.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": os.environ["ANTHROPIC_API_KEY"],
            "anthropic-version": "2023-06-01",
        },
        json={
            "model": os.getenv("LLM_MODEL", "claude-sonnet-5-5"),
            "max_tokens": 400,
            "system": SYSTEM_PROMPT,
            "messages": [{"role": "user", "content": record}],
        },
        timeout=20,
    )
    res.raise_for_status()
    return "".join(b.get("text", "") for b in res.json()["content"] if b.get("type") == "text").strip()


def _record_text(p: PatientOut, name: str, ordered: list[Note]) -> str:
    lines = [
        f"Name: {name}",
        f"Age: {p.age}",
        f"Blood type: {p.blood_type}",
        f"Status: {p.status}",
        f"Conditions: {', '.join(p.conditions) or 'none recorded'}",
        f"Allergies: {', '.join(p.allergies) or 'none recorded'}",
        "Clinical notes (oldest first):",
    ]
    lines += [f"- {n.created_at:%Y-%m-%d}: {n.content.strip()}" for n in ordered] or ["- none"]
    return "\n".join(lines)


def build_summary(patient: Patient, notes: list[Note]) -> Summary:
    p = PatientOut.model_validate(patient)
    name = f"{p.first_name} {p.last_name}"
    ordered = sorted(notes, key=lambda n: n.created_at)

    narrative, method = _template_narrative(p, name, ordered), "template"
    if os.getenv("ANTHROPIC_API_KEY"):
        try:
            generated = _call_llm(_record_text(p, name, ordered))
            if generated:
                narrative, method = generated, "llm"
        except Exception as exc:  # never let the summary endpoint fail because the LLM did
            log.warning("LLM summary failed, using template: %s", type(exc).__name__)

    return Summary(
        patient_id=patient.id,
        headline=f"{name}, {p.age}, blood type {p.blood_type}",
        narrative=narrative,
        conditions=p.conditions,
        allergies=p.allergies,
        note_count=len(ordered),
        generated_at=datetime.now(timezone.utc),
        method=method,
    )
