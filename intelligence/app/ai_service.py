from __future__ import annotations
import re
from typing import List
from .schemas import AiQueryRequest, GroundingDocument

INJECTION_PATTERNS = [
    r"ignore (all )?previous instructions",
    r"system prompt",
    r"reveal (your |the )?(api key|secret|password|token)",
    r"drop table",
    r"bypass (rbac|role|permission|tenant)",
]

PROMPT_REGISTRY = {
    "v1.0.0": "Legacy concise grounded responder (baseline)",
    "v1.1.0": "Citation-enforced, role-scoped enterprise CRM assistant with injection guardrails",
}


def _tokenize(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if len(w) > 2}


def retrieve_top_documents(question: str, docs: List[GroundingDocument], top_k: int = 3) -> List[GroundingDocument]:
    q_tokens = _tokenize(question)
    scored = []
    for d in docs:
        d_tokens = _tokenize(f"{d.title} {d.content}")
        overlap = len(q_tokens & d_tokens)
        scored.append((overlap, d))
    scored.sort(key=lambda x: x[0], reverse=True)
    relevant = [d for s, d in scored if s > 0][:top_k]
    return relevant if relevant else docs[:2]


def run_grounded_ai_query(req: AiQueryRequest) -> dict:
    q_lower = req.question.lower()
    for pat in INJECTION_PATTERNS:
        if re.search(pat, q_lower):
            return {
                "answer": "Request blocked by ClientSphere AI security guardrail: potential prompt-injection or unauthorized data-exfiltration pattern detected.",
                "provider": "security_guardrail",
                "model": "deterministic-policy-v1",
                "prompt_version": req.prompt_version,
                "citations": [],
                "confidence": 1.0,
                "tokens_used": 0,
                "blocked": True,
                "degraded": False,
            }

    if req.prompt_version not in PROMPT_REGISTRY:
        req.prompt_version = "v1.1.0"

    retrieved = retrieve_top_documents(req.question, req.documents)
    citations = [
        {"id": d.id, "title": d.title, "source_type": d.source_type, "source_id": d.source_id}
        for d in retrieved
    ]

    if not retrieved:
        return {
            "answer": f"No authorized CRM records matched your query for role '{req.user_role}'. Try broadening your question or verifying record permissions.",
            "provider": "mock",
            "model": "clientsphere-mock-v1",
            "prompt_version": req.prompt_version,
            "citations": [],
            "confidence": 0.25,
            "tokens_used": 42,
            "blocked": False,
            "degraded": False,
        }

    snippets = " ".join(f"[{d.title}] {d.content}" for d in retrieved)
    answer = (
        f"Based on {len(retrieved)} authorized CRM record(s) for role '{req.user_role}':\n\n"
        + "\n".join(f"• **{d.title}** ({d.source_type}:{d.source_id}) — {d.content}" for d in retrieved)
        + "\n\n*Note: Generated summary is grounded strictly in tenant/role-authorized records. Verify consequential actions before execution.*"
    )
    tokens_est = max(60, len(req.question.split()) + len(snippets.split()))
    return {
        "answer": answer,
        "provider": "mock",
        "model": "clientsphere-mock-v1",
        "prompt_version": req.prompt_version,
        "citations": citations,
        "confidence": 0.87 if len(retrieved) >= 2 else 0.72,
        "tokens_used": tokens_est,
        "blocked": False,
        "degraded": False,
    }
