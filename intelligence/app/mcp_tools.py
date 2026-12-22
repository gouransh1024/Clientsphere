from __future__ import annotations

MCP_TOOL_SCHEMAS = [
    {
        "name": "search_crm_records",
        "mode": "read_only",
        "allowed_roles": ["admin", "sales_manager", "sales_rep", "marketing", "support"],
        "description": "Search tenant- and role-authorized CRM records (companies, contacts, leads).",
        "timeout_seconds": 5,
        "input_schema": {
            "type": "object",
            "properties": {
                "entity_type": {"type": "string", "enum": ["lead", "contact", "company", "opportunity"]},
                "query": {"type": "string", "minLength": 1, "maxLength": 120},
            },
            "required": ["entity_type", "query"],
        },
    },
    {
        "name": "calculate_lead_score",
        "mode": "read_only",
        "allowed_roles": ["admin", "sales_manager", "sales_rep", "marketing"],
        "description": "Compute explainable lead priority score from normalized attributes.",
        "timeout_seconds": 3,
        "input_schema": {
            "type": "object",
            "properties": {
                "email": {"type": "string"},
                "company_name": {"type": "string"},
                "source": {"type": "string"},
            },
            "required": ["email"],
        },
    },
    {
        "name": "update_opportunity_discount",
        "mode": "write_requires_approval",
        "allowed_roles": ["admin", "sales_manager"],
        "description": "Apply approved discount to an opportunity. Requires HITL approval above 15% and an idempotency key.",
        "timeout_seconds": 8,
        "input_schema": {
            "type": "object",
            "properties": {
                "opportunity_id": {"type": "string"},
                "discount_percent": {"type": "number", "minimum": 0, "maximum": 50},
                "idempotency_key": {"type": "string"},
            },
            "required": ["opportunity_id", "discount_percent", "idempotency_key"],
        },
    },
]
