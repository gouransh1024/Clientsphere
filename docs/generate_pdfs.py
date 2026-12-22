"""
ClientSphere PDF Generator
Creates two publication-grade PDFs using ReportLab with authentic
Emerald Green (#059669), Royal Purple (#6D28D9), and Sky Blue (#0284C7) styling:
  1. docs/PDF_1_Architecture_and_System_Design.pdf
  2. docs/PDF_2_Workflows_Operations_and_Assessment_Handbook.pdf
"""
from __future__ import annotations
import os
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, HRFlowable
)
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon

# Authentic Brand Palette
EMERALD = colors.HexColor("#059669")
EMERALD_LIGHT = colors.HexColor("#ECFDF5")
PURPLE = colors.HexColor("#6D28D9")
PURPLE_LIGHT = colors.HexColor("#F5F3FF")
SKY = colors.HexColor("#0284C7")
SKY_LIGHT = colors.HexColor("#F0F9FF")
SLATE_DARK = colors.HexColor("#0F172A")
SLATE_MID = colors.HexColor("#475569")
SLATE_BORDER = colors.HexColor("#CBD5E1")
SLATE_BG = colors.HexColor("#F8FAFC")


def build_styles():
    base = getSampleStyleSheet()
    return {
        "kicker": ParagraphStyle("kicker", parent=base["Normal"], fontSize=8.5, textColor=SKY, fontName="Helvetica-Bold", spaceAfter=4, leading=11),
        "title": ParagraphStyle("title", parent=base["Title"], fontSize=24, textColor=SLATE_DARK, fontName="Helvetica-Bold", alignment=0, spaceAfter=8, leading=28),
        "subtitle": ParagraphStyle("subtitle", parent=base["Normal"], fontSize=11, textColor=SLATE_MID, spaceAfter=14, leading=15),
        "h1": ParagraphStyle("h1", parent=base["Heading1"], fontSize=14, textColor=PURPLE, fontName="Helvetica-Bold", spaceBefore=14, spaceAfter=6, leading=18),
        "h2": ParagraphStyle("h2", parent=base["Heading2"], fontSize=11, textColor=EMERALD, fontName="Helvetica-Bold", spaceBefore=10, spaceAfter=4, leading=14),
        "body": ParagraphStyle("body", parent=base["Normal"], fontSize=9.2, textColor=SLATE_DARK, spaceAfter=6, leading=13),
        "bullet": ParagraphStyle("bullet", parent=base["Normal"], fontSize=9.0, textColor=SLATE_DARK, leftIndent=14, spaceAfter=3, leading=12.5),
        "caption": ParagraphStyle("caption", parent=base["Normal"], fontSize=8, textColor=SLATE_MID, alignment=1, spaceBefore=3, spaceAfter=10),
        "small": ParagraphStyle("small", parent=base["Normal"], fontSize=8, textColor=SLATE_DARK, leading=10.5),
    }


def header_footer(canvas, doc):
    canvas.saveState()
    w, h = letter
    # Top tricolor accent bar
    canvas.setFillColor(EMERALD)
    canvas.rect(0, h - 6, w / 3, 6, stroke=0, fill=1)
    canvas.setFillColor(SKY)
    canvas.rect(w / 3, h - 6, w / 3, 6, stroke=0, fill=1)
    canvas.setFillColor(PURPLE)
    canvas.rect(2 * w / 3, h - 6, w / 3, 6, stroke=0, fill=1)

    # Footer
    canvas.setStrokeColor(SLATE_BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(0.65 * inch, 0.55 * inch, w - 0.65 * inch, 0.55 * inch)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(SLATE_MID)
    canvas.drawString(0.65 * inch, 0.38 * inch, "ClientSphere  |  Project 06  |  Enterprise CRM, Sales Pipeline & Workflow Automation")
    canvas.drawRightString(w - 0.65 * inch, 0.38 * inch, f"Page {doc.page}")
    canvas.restoreState()


def make_table(data, col_widths, header_color=PURPLE):
    t = Table(data, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), header_color),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8.2),
        ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 1), (-1, -1), 7.8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_BG]),
        ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]))
    return t


def draw_arrow(d, x1, y1, x2, y2, color=SLATE_MID):
    d.add(Line(x1, y1, x2, y2, strokeColor=color, strokeWidth=1.3))
    if abs(x2 - x1) >= abs(y2 - y1):
        dir_x = 1 if x2 > x1 else -1
        d.add(Polygon([x2, y2, x2 - 6 * dir_x, y2 + 3.5, x2 - 6 * dir_x, y2 - 3.5], fillColor=color, strokeColor=color))
    else:
        dir_y = 1 if y2 > y1 else -1
        d.add(Polygon([x2, y2, x2 - 3.5, y2 - 6 * dir_y, x2 + 3.5, y2 - 6 * dir_y], fillColor=color, strokeColor=color))


def draw_box(d, x, y, w, h, title, subtitle, fill, stroke, title_color=SLATE_DARK):
    d.add(Rect(x, y, w, h, rx=6, ry=6, fillColor=fill, strokeColor=stroke, strokeWidth=1.2))
    d.add(String(x + w / 2, y + h - 16, title, textAnchor="middle", fontName="Helvetica-Bold", fontSize=8.5, fillColor=title_color))
    if subtitle:
        lines = subtitle.split("\n")
        sy = y + h - 29
        for ln in lines:
            d.add(String(x + w / 2, sy, ln, textAnchor="middle", fontName="Helvetica", fontSize=6.8, fillColor=SLATE_MID))
            sy -= 9


def build_architecture_diagram():
    d = Drawing(490, 215)
    # Row 1: Client -> Next.js UI
    draw_box(d, 10, 145, 130, 56, "Browser / Roles", "Admin | Manager | Rep\nMarketing | Support", SKY_LIGHT, SKY, SKY)
    draw_box(d, 180, 145, 140, 56, "Next.js 15 Frontend", "App Router + TypeScript\nPort 3000 (Role UI)", EMERALD_LIGHT, EMERALD, EMERALD)
    draw_box(d, 355, 145, 125, 56, "External Webhooks", "HMAC-SHA256 Signed\nEmail / Telephony", PURPLE_LIGHT, PURPLE, PURPLE)

    # Row 2: Express API & FastAPI Intelligence
    draw_box(d, 95, 72, 165, 56, "Node.js Express API", "REST /api/v1 | JWT RBAC\nOptimistic Lock | Port 4000", PURPLE_LIGHT, PURPLE, PURPLE)
    draw_box(d, 300, 72, 180, 56, "Python FastAPI Service", "CSV Dedup | Lead Scoring\nForecast | AI & Agent | Port 8000", SKY_LIGHT, SKY, SKY)

    # Row 3: Data & Infra
    draw_box(d, 20, 4, 155, 48, "PostgreSQL + pgvector", "ACID System of Record\nLocal: node:sqlite adapter", EMERALD_LIGHT, EMERALD, EMERALD)
    draw_box(d, 195, 4, 120, 48, "Redis 7 Cache/Jobs", "Rate Limits & Queues\nIdempotent Retries", SKY_LIGHT, SKY, SKY)
    draw_box(d, 335, 4, 145, 48, "Automation Worker", "Loop Guard & Delays\nAudit Trail Logging", PURPLE_LIGHT, PURPLE, PURPLE)

    draw_arrow(d, 140, 173, 180, 173, SKY)
    draw_arrow(d, 250, 145, 190, 128, EMERALD)
    draw_arrow(d, 417, 145, 250, 128, PURPLE)
    draw_arrow(d, 260, 100, 300, 100, PURPLE)
    draw_arrow(d, 140, 72, 100, 52, EMERALD)
    draw_arrow(d, 210, 72, 245, 52, SKY)
    draw_arrow(d, 390, 72, 405, 52, PURPLE)
    return d


def build_agent_workflow_diagram():
    d = Drawing(490, 105)
    draw_box(d, 4, 24, 78, 56, "1. Plan", "Parse intent &\nidempotency key", SKY_LIGHT, SKY, SKY)
    draw_box(d, 102, 24, 82, 56, "2. Retrieve", "Role/tenant\nscoped docs", EMERALD_LIGHT, EMERALD, EMERALD)
    draw_box(d, 204, 24, 84, 56, "3. Guardrail", "Injection check\n& <=15% policy", PURPLE_LIGHT, PURPLE, PURPLE)
    draw_box(d, 308, 24, 84, 56, "4. HITL Gate", "Pause for Mgr/\nAdmin approval", SKY_LIGHT, SKY, SKY)
    draw_box(d, 412, 24, 74, 56, "5. Commit", "Audit log +\nexecute safely", EMERALD_LIGHT, EMERALD, EMERALD)

    draw_arrow(d, 82, 52, 102, 52, SLATE_MID)
    draw_arrow(d, 184, 52, 204, 52, SLATE_MID)
    draw_arrow(d, 288, 52, 308, 52, SLATE_MID)
    draw_arrow(d, 392, 52, 412, 52, SLATE_MID)
    return d


def generate_pdf_1(out_path: str):
    s = build_styles()
    doc = SimpleDocTemplate(out_path, pagesize=letter, leftMargin=0.65 * inch, rightMargin=0.65 * inch, topMargin=0.65 * inch, bottomMargin=0.7 * inch)
    story = []

    story.append(Paragraph("PROJECT 06  •  TECHNICAL ARCHITECTURE SPECIFICATION", s["kicker"]))
    story.append(Paragraph("ClientSphere: Architecture &amp; System Design", s["title"]))
    story.append(Paragraph("Enterprise CRM, Sales Pipeline &amp; Workflow Automation Platform  |  Green, Purple &amp; Sky Blue Edition  |  Version 1.0", s["subtitle"]))
    story.append(HRFlowable(width="100%", thickness=1.5, color=EMERALD, spaceAfter=14))

    # Executive Summary Cards
    cards = [[
        Paragraph("<b>Frontend Layer</b><br/>Next.js 15 App Router, React 19,<br/>TypeScript, Tailwind, TanStack Query", s["small"]),
        Paragraph("<b>Core Business API</b><br/>Node.js 22, Express, JWT RBAC,<br/>Optimistic Locking, OpenAPI 3.1", s["small"]),
        Paragraph("<b>Intelligence &amp; AI</b><br/>Python 3.13, FastAPI, Pydantic v2,<br/>Lead Scoring, Forecast &amp; Agent", s["small"]),
        Paragraph("<b>Data &amp; Security</b><br/>PostgreSQL + pgvector migrations,<br/>ACID SQLite local, Audit Logs", s["small"]),
    ]]
    ct = Table(cards, colWidths=[1.75 * inch] * 4)
    ct.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), EMERALD_LIGHT),
        ("BACKGROUND", (1, 0), (1, 0), PURPLE_LIGHT),
        ("BACKGROUND", (2, 0), (2, 0), SKY_LIGHT),
        ("BACKGROUND", (3, 0), (3, 0), EMERALD_LIGHT),
        ("BOX", (0, 0), (0, 0), 1, EMERALD),
        ("BOX", (1, 0), (1, 0), 1, PURPLE),
        ("BOX", (2, 0), (2, 0), 1, SKY),
        ("BOX", (3, 0), (3, 0), 1, EMERALD),
        ("PADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(ct)
    story.append(Spacer(1, 14))

    story.append(Paragraph("1. System Architecture &amp; Service Boundaries", s["h1"]))
    story.append(Paragraph(
        "ClientSphere follows a strictly modular multi-service architecture. The Next.js frontend provides a responsive, role-isolated user interface. "
        "The Node.js/Express REST API is the authoritative owner of authentication, RBAC enforcement, CRM entities, transactions, webhooks, and audit logs. "
        "The Python/FastAPI service is bounded to compute-heavy analytics, CSV normalization/deduplication, explainable lead scoring, grounded AI retrieval, and bounded agent orchestration.",
        s["body"]
    ))
    story.append(build_architecture_diagram())
    story.append(Paragraph("Figure 1: ClientSphere end-to-end layered service architecture and data flow.", s["caption"]))

    story.append(Paragraph("2. Strict 5-Role RBAC &amp; UI Categorization Matrix", s["h1"]))
    story.append(Paragraph(
        "A core design requirement is zero-leakage role isolation: normal users cannot see navigation options reserved for administrators or managers. "
        "Permissions are defined once in backend/src/config/index.ts (MODULE_PERMISSIONS), enforced server-side via requireRoles() returning HTTP 403 Forbidden, and returned dynamically to the UI at login.",
        s["body"]
    ))
    rbac_data = [
        ["Module / Capability", "Admin", "Sales Mgr", "Sales Rep", "Marketing", "Support"],
        ["Dashboard Overview", "Full Org", "Team", "Personal", "Lead KPIs", "Health"],
        ["Leads & Explainable Scoring", "All + Delete", "Team + Delete", "Own/Team", "All + Create", "Hidden (403)"],
        ["Contacts & Companies (M2M)", "All CRUD", "All CRUD", "All CRUD", "Write", "Read-Only"],
        ["Pipeline Kanban & Deal Teams", "All Deals", "All Deals", "Own/Collab", "Hidden (403)", "Hidden (403)"],
        ["Activities & Follow-Up Tasks", "All", "All", "All", "All", "All"],
        ["CSV Import & Dedup Wizard", "Yes", "Yes", "Hidden (403)", "Yes", "Hidden (403)"],
        ["Workflow Automation Engine", "Manage", "View / Sim", "Hidden (403)", "Hidden (403)", "Hidden (403)"],
        ["Forecasting & Sales Velocity", "Org-Wide", "Team", "Hidden (403)", "Hidden (403)", "Hidden (403)"],
        ["Integrations & Consent", "Configure", "Hidden (403)", "Hidden (403)", "Consent View", "Hidden (403)"],
        ["AI Copilot & Agent Approvals", "Full + Approve", "Full + Approve", "Copilot Only", "Copilot Only", "Q&A Only"],
        ["Admin: Users, Audit, Flags", "YES", "HIDDEN (403)", "HIDDEN (403)", "HIDDEN (403)", "HIDDEN (403)"],
    ]
    story.append(make_table(rbac_data, [2.1 * inch, 0.98 * inch, 0.98 * inch, 0.98 * inch, 0.98 * inch, 0.98 * inch], header_color=PURPLE))

    story.append(PageBreak())
    story.append(Paragraph("3. Relational Database Schema &amp; pgvector Design", s["h1"]))
    story.append(Paragraph(
        "Three versioned PostgreSQL migrations (backend/db/migrations/001–003) establish multi-tenant integrity, strict foreign keys, check constraints, optimistic concurrency version columns, and vector embeddings. "
        "For zero-setup local execution without Docker, the backend automatically uses an ACID-compliant node:sqlite engine with identical relational semantics.",
        s["body"]
    ))
    schema_data = [
        ["Table / Entity", "Purpose & Key Relationships", "Integrity / Concurrency Controls"],
        ["tenants, teams, users", "Multi-tenant hierarchy & 5 RBAC roles", "Unique email, CHECK role enum, hashed passwords (scrypt)"],
        ["refresh_tokens", "Revocable session tokens", "SHA-256 token hash stored, revoked flag on logout"],
        ["companies & contacts", "Core CRM accounts & people", "Unique (tenant_id, dedup_key/email), version column"],
        ["contact_companies (M2M)", "Contact linked to multiple companies", "UNIQUE(contact_id, company_id), relationship_role"],
        ["leads", "Prospects with score_factors JSON", "Normalized email dedup_key, optimistic locking version"],
        ["pipelines & opportunities", "Sales stages, ARR, probability", "CHECK status/probability, version conflict -> 409"],
        ["opportunity_team_members", "Multi-rep deal collaboration & splits", "UNIQUE(opportunity_id, user_id), split_percent 0..100"],
        ["activities", "Calls, emails, tasks, follow-ups", "Indexed by (tenant_id, entity_type, entity_id)"],
        ["automation_rules/execs", "Triggers, conditions & history", "UNIQUE idempotency_key + max_depth loop guard"],
        ["ai_documents", "Tenant/role-aware RAG + pgvector", "allowed_roles[], is_revoked, embedding vector(1536)"],
        ["agent_checkpoints", "Stateful HITL workflow checkpoints", "UNIQUE idempotency_key, approved_by FK"],
        ["audit_logs & feature_flags", "Immutable trail & kill switches", "Indexed by (tenant_id, created_at DESC)"],
    ]
    story.append(make_table(schema_data, [1.85 * inch, 2.55 * inch, 2.6 * inch], header_color=EMERALD))

    story.append(Paragraph("4. Key Architectural Trade-Offs", s["h1"]))
    trades = [
        "<b>Express Core API + FastAPI Intelligence Split:</b> Keeps Node.js fast and cohesive for I/O-bound REST/RBAC while leveraging Python's ecosystem (Pydantic v2, CSV pipelines, analytics, pytest) for scoring and AI orchestration.",
        "<b>PostgreSQL Production Migrations + SQLite Local Adapter:</b> Guarantees full production pgvector/Docker fidelity while ensuring the app and automated test suites run reliably in seconds even where Docker is unavailable.",
        "<b>Deterministic Mock AI Provider + OpenAI-Compatible Boundary:</b> CI quality gates and live reviews never break due to external API quota or latency; toggling AI_PROVIDER connects a live hosted model without code changes.",
        "<b>Optimistic Concurrency (version field):</b> Eliminates silent lost updates on concurrent lead/deal edits by returning HTTP 409 Conflict whenever a client submits a stale record version.",
        "<b>Defense-in-Depth Security:</b> scrypt password hashing, HMAC-SHA256 webhook verification, timing-safe comparisons, correlation request IDs, structured redacted logging, and kill-switch feature flags.",
    ]
    for b in trades:
        story.append(Paragraph(f"•  {b}", s["bullet"]))

    story.append(Paragraph("5. REST API Surface &amp; Error Contract", s["h1"]))
    story.append(Paragraph(
        "All versioned API routes live under /api/v1 with consistent response envelopes: { success: true, data, meta, requestId } on success and "
        "{ success: false, error: { code, message, details }, requestId } on error. OpenAPI 3.1 JSON is served live at GET /api/v1/openapi.json.",
        s["body"]
    ))
    api_data = [
        ["Method & Endpoint", "Service Owner", "Auth / Scope", "Key Behavior"],
        ["POST /api/v1/auth/login|refresh|logout", "Express", "Public / Token", "JWT issue, refresh rotation, revocation"],
        ["GET /api/v1/dashboard", "Express", "Authenticated", "Role-scoped KPIs & activity timeline"],
        ["GET/POST/PATCH/DEL /api/v1/leads", "Express", "leads / leadsDelete", "Dedup (409), scoring, optimistic lock (409)"],
        ["GET/POST /api/v1/contacts/:id/companies", "Express", "contactsWrite", "Links M2M advisor/buyer associations"],
        ["PATCH /api/v1/opportunities/:id/stage", "Express", "opportunitiesWrite", "Stage move triggers automation rules"],
        ["POST /api/v1/imports/process", "Express → FastAPI", "imports", "CSV validation, dedup, scoring & commit"],
        ["POST /api/v1/integrations/webhooks/lead-capture", "Express", "HMAC-SHA256", "Signed external lead capture endpoint"],
        ["GET /api/v1/forecasting", "Express → FastAPI", "Admin / Manager", "Sales velocity & weighted forecast + fallback"],
        ["POST /api/v1/ai/query", "Express → FastAPI", "Authenticated", "Role-filtered RAG, guardrails & fallback"],
        ["POST /api/v1/ai/checkpoints/:id/decision", "Express", "Admin / Manager", "Approve/reject HITL agentic proposal"],
        ["GET /api/v1/admin/users|audit-logs|flags", "Express", "Admin ONLY (403)", "RBAC console, audit trail, kill switches"],
    ]
    story.append(make_table(api_data, [2.45 * inch, 1.15 * inch, 1.2 * inch, 2.2 * inch], header_color=SKY))

    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)


def generate_pdf_2(out_path: str):
    s = build_styles()
    doc = SimpleDocTemplate(out_path, pagesize=letter, leftMargin=0.65 * inch, rightMargin=0.65 * inch, topMargin=0.65 * inch, bottomMargin=0.7 * inch)
    story = []

    story.append(Paragraph("PROJECT 06  •  WORKFLOWS, OPERATIONS &amp; ASSESSMENT HANDBOOK", s["kicker"]))
    story.append(Paragraph("ClientSphere: Workflows &amp; Assessment Evidence", s["title"]))
    story.append(Paragraph("End-to-End Business Flows, Automation &amp; Agentic State Machines, RCAs, Test Results &amp; 15-Assessment Map", s["subtitle"]))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PURPLE, spaceAfter=14))

    story.append(Paragraph("1. Bounded Stateful Agentic Workflow (HITL)", s["h1"]))
    story.append(Paragraph(
        "Consequential AI proposals (such as discounting an enterprise opportunity above 15%) never execute blindly. "
        "The FastAPI agent workflow (intelligence/app/agent_workflow.py) models explicit states with idempotency keys and pauses safely for Manager or Admin approval.",
        s["body"]
    ))
    story.append(build_agent_workflow_diagram())
    story.append(Paragraph("Figure 2: Bounded multi-step agentic discount proposal workflow with human-in-the-loop gate.", s["caption"]))

    story.append(Paragraph("2. Core End-to-End Business Workflows", s["h1"]))
    wf_data = [
        ["Workflow", "Trigger / Entry", "Processing Steps", "Safety / Guardrail"],
        ["Lead Capture & Scoring", "UI form, CSV batch, or HMAC webhook", "Normalize email -> check dedup_key -> compute explainable score factors -> store lead -> trigger automations", "409 Duplicate rejection; HMAC-SHA256 verification"],
        ["Many-to-Many Relationship", "Link Contact ↔ Company panel", "Insert contact_companies row with relationship_role (e.g. Board Advisor) -> refresh views -> audit log", "UNIQUE(contact_id, company_id) constraint"],
        ["Deal Stage & Automation", "Move deal card on Kanban board", "Verify optimistic version -> update stage/probability -> evaluate rules -> create follow-up task", "409 Version conflict; idempotency key & max_depth loop guard"],
        ["Forecasting & Velocity", "Manager/Admin opens Forecasting", "Express sends open/won/lost deals to FastAPI -> returns weighted ARR, win rate, daily velocity", "Express graceful fallback if FastAPI is offline"],
        ["Grounded AI Q&A", "User submits question in AI Copilot", "Check feature flag -> pre-filter ai_documents by role -> FastAPI guardrail & retrieval -> log metadata", "Prompt-injection blocker; zero secret logging; fallback"],
    ]
    story.append(make_table(wf_data, [1.45 * inch, 1.45 * inch, 2.35 * inch, 1.75 * inch], header_color=EMERALD))

    story.append(Paragraph("3. Quantitative Formulas (Sales Intelligence)", s["h1"]))
    story.append(Paragraph("•  <b>Weighted Forecast</b> = Σ (Open Opportunity Amount × Stage Probability %)", s["bullet"]))
    story.append(Paragraph("•  <b>Win Rate (%)</b> = Closed Won Count ÷ (Closed Won + Closed Lost) × 100", s["bullet"]))
    story.append(Paragraph("•  <b>Sales Velocity ($/day)</b> = (Open Deals × Average Deal Size × Win Rate) ÷ Average Sales Cycle Days", s["bullet"]))
    story.append(Paragraph("•  <b>Explainable Lead Score (0–100)</b> = Base(35) + CorporateDomain(+22) / FreeEmail(-10) + Company(+15) + Phone(+10) + SourceBonus(+8..+18)", s["bullet"]))

    story.append(PageBreak())
    story.append(Paragraph("4. Incident Simulation &amp; Root Cause Analysis (Assessment 15)", s["h1"]))
    rca_data = [
        ["Incident Scenario", "Root Cause", "Remediation Implemented", "Regression Proof"],
        ["Duplicate Lead Imports", "Case-sensitive email retry bypassed check", "Lowercase dedup_key in FastAPI + DB UNIQUE check (409)", "pytest dedup & Node test #4"],
        ["Unauthorized Visibility", "Missing server-side role/team scope", "requireRoles() (403) + SQL owner/collab filtering", "Node tests #2, #5, #8"],
        ["Runaway Automation", "Recursive stage-change rule trigger", "Idempotency key + max_depth loop guard (skipped_loop_guard)", "Automation Simulator UI"],
        ["Inaccurate Forecast", "Unweighted sum included lost deals", "FastAPI filters open vs won/lost with documented assumptions", "pytest forecast test"],
        ["AI Outage / Injection", "LLM timeout or adversarial prompt", "Injection regex block + timeout fallback + admin kill switch", "pytest injection & Node #7"],
    ]
    story.append(make_table(rca_data, [1.4 * inch, 1.65 * inch, 2.35 * inch, 1.6 * inch], header_color=SKY))

    story.append(Paragraph("5. Verified Automated Test Evidence", s["h1"]))
    test_data = [
        ["Suite", "Command", "Passed", "Coverage Focus"],
        ["Express Backend API", "cd backend && npm test", "8 / 8 PASS", "Health/ready, RBAC 403s (rep & support), Admin access, dedup 409, optimistic lock 409, M2M links, HMAC webhook, AI fallback"],
        ["FastAPI Intelligence", "cd intelligence && python -m pytest -v", "6 / 6 PASS", "Health/ready, CSV dedup/validation/scoring, sales forecast math, prompt-injection block, HITL agent idempotency, AI eval gate"],
        ["CI/CD Quality Gate", ".github/workflows/ci.yml", "Configured", "Node typecheck/test, Python pytest, deterministic AI eval threshold >= 90%, Next.js production build"],
    ]
    story.append(make_table(test_data, [1.5 * inch, 2.0 * inch, 0.9 * inch, 2.6 * inch], header_color=EMERALD))

    story.append(Paragraph("6. Complete 15-Assessment Deliverables Map", s["h1"]))
    asmt_data = [
        ["#", "Assessment", "Primary Artifact / Implementation Path"],
        ["01", "CRM Frontend + AI UX", "frontend/src/components/* (Green/Purple/Sky UI, Kanban, M2M, AI Copilot)"],
        ["02", "CRM Backend APIs + LLM API", "backend/src/routes/* (Express REST /api/v1, Zod validation, AI proxy)"],
        ["03", "Relational Model + Vectors", "backend/db/migrations/001–003 (M2M, Deal Teams, pgvector, Audit)"],
        ["04", "Access Control + AI Security", "backend/src/middleware/index.ts (requireRoles 403), Sidebar RBAC, guardrails"],
        ["05", "Python Lead Processing", "intelligence/app/lead_processor.py + sample_data/leads_sample.csv"],
        ["06", "FastAPI Sales Intelligence", "intelligence/app/analytics.py + ai_service.py"],
        ["07", "Workflow Automation + Agent", "backend/src/services/automationService.ts + intelligence/app/agent_workflow.py"],
        ["08", "Integrations + MCP Tools", "backend/src/routes/integrations.ts (HMAC) + intelligence/app/mcp_tools.py"],
        ["09", "Docker CRM Stack", "docker-compose.yml + Dockerfiles (non-root, healthchecks, limits)"],
        ["10", "Git Collaboration & Prompts", "CODEOWNERS + intelligence/prompts/crm_assistant_v1.1.0.md"],
        ["11", "CI/CD & AI Quality Gates", ".github/workflows/ci.yml (Eval gate >= 90%)"],
        ["12", "Test Strategy & Eval Harness", "backend/src/tests/api.test.ts + intelligence/tests/ + eval_harness.py"],
        ["13", "API & AI Documentation", "backend/src/docs/openapi.ts + docs/ClientSphere.postman_collection.json"],
        ["14", "Production Deploy & Flags", "docker-compose.yml, /health, /ready, /metrics, feature_flags kill switches"],
        ["15", "Incident Simulation & RCAs", "docs/INCIDENT_RCA.md + automated regression tests"],
    ]
    story.append(make_table(asmt_data, [0.4 * inch, 2.0 * inch, 4.6 * inch], header_color=PURPLE))

    story.append(Spacer(1, 10))
    story.append(Paragraph("7. Quick-Reference Demo Credentials", s["h2"]))
    creds = [
        ["Role", "Email", "Password", "Admin Console Visible?"],
        ["CRM Administrator", "admin@clientsphere.io", "Admin@123!", "YES (Full Access)"],
        ["Sales Manager", "manager@clientsphere.io", "Manager@123!", "NO (Hidden & 403)"],
        ["Sales Representative", "rep@clientsphere.io", "Rep@123!", "NO (Hidden & 403)"],
        ["Marketing User", "marketing@clientsphere.io", "Marketing@123!", "NO (Hidden & 403)"],
        ["Support User", "support@clientsphere.io", "Support@123!", "NO (Hidden & 403)"],
    ]
    story.append(make_table(creds, [1.7 * inch, 2.1 * inch, 1.4 * inch, 1.8 * inch], header_color=SKY))

    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)


if __name__ == "__main__":
    base = os.path.dirname(os.path.abspath(__file__))
    pdf1 = os.path.join(base, "PDF_1_Architecture_and_System_Design.pdf")
    pdf2 = os.path.join(base, "PDF_2_Workflows_Operations_and_Assessment_Handbook.pdf")
    generate_pdf_1(pdf1)
    generate_pdf_2(pdf2)
    print(f"Generated:\n  - {pdf1}\n  - {pdf2}")
