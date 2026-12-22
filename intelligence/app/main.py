from __future__ import annotations
import uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from .schemas import AgentRunRequest, AiQueryRequest, CsvProcessRequest, ForecastRequest
from .lead_processor import process_lead_csv
from .analytics import compute_sales_forecast
from .ai_service import PROMPT_REGISTRY, run_grounded_ai_query
from .agent_workflow import execute_discount_agent
from .mcp_tools import MCP_TOOL_SCHEMAS
from .eval_harness import run_evaluation_suite

app = FastAPI(
    title="ClientSphere Sales Intelligence & AI Service",
    version="1.0.0",
    description="FastAPI microservice for CSV normalization, deduplication, explainable lead scoring, sales forecasting, grounded AI Q&A, bounded agent workflows, and evaluation.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_correlation_id(request: Request, call_next):
    req_id = request.headers.get("x-request-id") or str(uuid.uuid4())
    response = await call_next(request)
    response.headers["X-Request-Id"] = req_id
    return response


@app.get("/health")
def health():
    return {"status": "ok", "service": "clientsphere-intelligence"}


@app.get("/ready")
def ready():
    return {"status": "ready", "prompt_versions": list(PROMPT_REGISTRY.keys())}


@app.post("/api/v1/leads/process-csv")
def process_csv(payload: CsvProcessRequest):
    return process_lead_csv(payload.filename, payload.csv_content)


@app.post("/api/v1/analytics/forecast")
def forecast(payload: ForecastRequest):
    return compute_sales_forecast(payload)


@app.post("/api/v1/ai/query")
def ai_query(payload: AiQueryRequest):
    return run_grounded_ai_query(payload)


@app.post("/api/v1/agent/discount-proposal")
def agent_discount(payload: AgentRunRequest):
    return execute_discount_agent(payload)


@app.get("/api/v1/ai/prompts")
def list_prompts():
    return {"active": "v1.1.0", "versions": PROMPT_REGISTRY}


@app.get("/api/v1/ai/mcp-tools")
def list_mcp_tools():
    return {"tools": MCP_TOOL_SCHEMAS}


@app.get("/api/v1/ai/evaluate")
def evaluate_ai():
    return run_evaluation_suite()
