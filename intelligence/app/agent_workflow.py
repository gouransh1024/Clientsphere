from __future__ import annotations
from datetime import datetime, timezone
from typing import Dict, Any
from .schemas import AgentRunRequest

# In-memory idempotency store (mirrored to PostgreSQL agent_checkpoints in production)
CHECKPOINT_STORE: Dict[str, dict[str, Any]] = {}


def execute_discount_agent(req: AgentRunRequest) -> dict:
    """
    Bounded stateful agent workflow:
    plan -> retrieve_policy -> validate_threshold -> (auto_approve | awaiting_approval)
    Enforces idempotency so retries never create duplicate approvals.
    """
    if req.idempotency_key in CHECKPOINT_STORE:
        return {**CHECKPOINT_STORE[req.idempotency_key], "idempotent_replay": True}

    now = datetime.now(timezone.utc).isoformat()
    requires_approval = req.requested_discount_percent > 15.0
    history = [
        {"state": "plan", "note": f"Evaluating {req.requested_discount_percent}% discount for {req.opportunity_id}", "ts": now},
        {"state": "retrieve_policy", "note": "Loaded pol-discount: autonomous limit is 15.0%", "ts": now},
        {
            "state": "validate_threshold",
            "note": (
                f"Exceeds 15% threshold -> routing to human-in-the-loop approval"
                if requires_approval
                else f"Within 15% policy -> eligible for autonomous approval"
            ),
            "ts": now,
        },
    ]

    final_state = "awaiting_approval" if requires_approval else "auto_approved"
    history.append({"state": final_state, "note": "Checkpoint persisted safely", "ts": now})

    result = {
        "idempotency_key": req.idempotency_key,
        "opportunity_id": req.opportunity_id,
        "current_state": final_state,
        "requires_approval": requires_approval,
        "proposed_action": {
            "tool": "update_opportunity_discount",
            "opportunity_id": req.opportunity_id,
            "requested_discount_percent": req.requested_discount_percent,
            "reason": req.reason,
        },
        "state_history": history,
        "idempotent_replay": False,
    }
    CHECKPOINT_STORE[req.idempotency_key] = result
    return result
