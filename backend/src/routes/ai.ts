import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { config, MODULE_PERMISSIONS } from '../config';
import { AuthenticatedRequest, requireAuth, requireRoles, sendError, sendOk } from '../middleware';

const router = Router();
router.use(requireAuth);

// Grounded AI Q&A with role-aware document retrieval & graceful degradation
router.post('/ai/query', requireRoles(MODULE_PERMISSIONS.aiAssistant), async (req, res) => {
  const schema = z.object({
    question: z.string().min(2).max(1000),
    promptVersion: z.string().default('v1.1.0'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Please provide a valid question.');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const flag = db.prepare(`SELECT enabled FROM feature_flags WHERE key = 'ai_copilot_enabled'`).get() as { enabled: number } | undefined;

  if ((flag?.enabled ?? 1) === 0) {
    sendOk(req, res, {
      answer: 'AI Copilot is currently disabled by an administrator. Core CRM workflows remain fully available.',
      provider: 'disabled',
      model: 'none',
      promptVersion: parsed.data.promptVersion,
      citations: [],
      degraded: true,
      confidence: 0,
    });
    return;
  }

  // Tenant- and role-aware retrieval filter BEFORE calling the model
  const allDocs = db.prepare(`
    SELECT id, source_type, source_id, title, content, allowed_roles FROM ai_documents
    WHERE tenant_id = ? AND is_revoked = 0
  `).all(user.tenantId);
  const authorizedDocs = allDocs.filter((d) => {
    const roles = JSON.parse(String(d.allowed_roles || '[]')) as string[];
    return roles.includes(user.role);
  });

  const started = Date.now();
  const correlationId = (req as AuthenticatedRequest).requestId;
  let result: Record<string, unknown>;
  let status = 'success';

  try {
    const resp = await fetch(`${config.intelligenceUrl}/api/v1/ai/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': correlationId,
        'X-Internal-Token': config.intelligenceToken,
      },
      body: JSON.stringify({
        question: parsed.data.question,
        user_role: user.role,
        tenant_id: user.tenantId,
        prompt_version: parsed.data.promptVersion,
        documents: authorizedDocs.map((d) => ({
          id: d.id,
          title: d.title,
          content: d.content,
          source_type: d.source_type,
          source_id: d.source_id,
        })),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) throw new Error(`FastAPI AI HTTP ${resp.status}`);
    result = (await resp.json()) as Record<string, unknown>;
    if (result.blocked) status = 'blocked';
  } catch {
    status = 'fallback';
    result = {
      answer: 'AI Intelligence service is temporarily unreachable. Showing graceful fallback: please use standard CRM search/filters to view authorized records.',
      provider: 'graceful_fallback',
      model: 'rule-fallback',
      prompt_version: parsed.data.promptVersion,
      citations: [],
      confidence: 0,
      degraded: true,
    };
  }

  const latencyMs = Date.now() - started;
  const logId = `air-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO ai_request_logs (id, tenant_id, user_id, correlation_id, prompt_version, provider, model, latency_ms, tokens_used, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    logId, user.tenantId, user.sub, correlationId,
    String(result.prompt_version || parsed.data.promptVersion),
    String(result.provider || 'mock'),
    String(result.model || 'clientsphere-mock-v1'),
    latencyMs,
    Number(result.tokens_used || 0),
    status,
    new Date().toISOString()
  );

  sendOk(req, res, { logId, correlationId, latencyMs, ...result });
});

router.post('/ai/feedback', requireRoles(MODULE_PERMISSIONS.aiAssistant), (req, res) => {
  const schema = z.object({ logId: z.string(), feedback: z.enum(['up', 'down']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Valid logId and feedback required');
    return;
  }
  const db = getDb();
  db.prepare(`UPDATE ai_request_logs SET feedback = ? WHERE id = ?`).run(parsed.data.feedback, parsed.data.logId);
  sendOk(req, res, { recorded: true });
});

// Agentic Workflow Checkpoints (Human-in-the-Loop Approvals)
router.get('/ai/checkpoints', requireRoles(MODULE_PERMISSIONS.aiAssistant), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rows = db.prepare(`
    SELECT c.*, u.full_name AS requested_by_name, a.full_name AS approved_by_name
    FROM agent_checkpoints c
    LEFT JOIN users u ON u.id = c.user_id
    LEFT JOIN users a ON a.id = c.approved_by
    WHERE c.tenant_id = ?
    ORDER BY c.created_at DESC
  `).all(user.tenantId).map((r) => ({
    ...r,
    proposed_action: JSON.parse(String(r.proposed_action || '{}')),
    state_history: JSON.parse(String(r.state_history || '[]')),
  }));
  sendOk(req, res, rows);
});

router.post('/ai/checkpoints/:id/decision', requireRoles(MODULE_PERMISSIONS.aiApprovals), (req, res) => {
  const schema = z.object({ decision: z.enum(['approved', 'rejected']), note: z.string().max(300).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Decision must be approved or rejected');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const cp = db.prepare(`SELECT * FROM agent_checkpoints WHERE id = ? AND tenant_id = ?`).get(req.params.id, user.tenantId);
  if (!cp) {
    sendError(req, res, 404, 'NOT_FOUND', 'Checkpoint not found');
    return;
  }
  const history = JSON.parse(String(cp.state_history || '[]')) as Array<Record<string, unknown>>;
  const now = new Date().toISOString();
  history.push({
    state: parsed.data.decision,
    note: `${user.name} (${user.role}) ${parsed.data.decision} action. ${parsed.data.note || ''}`.trim(),
    ts: now,
  });
  db.prepare(`
    UPDATE agent_checkpoints SET current_state = ?, approval_status = ?, approved_by = ?, state_history = ?, updated_at = ?
    WHERE id = ?
  `).run(parsed.data.decision === 'approved' ? 'executed' : 'rejected', parsed.data.decision, user.sub, JSON.stringify(history), now, req.params.id);

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: `agent.checkpoint_${parsed.data.decision}`, entityType: 'agent_checkpoint', entityId: String(req.params.id),
    requestId: (req as AuthenticatedRequest).requestId, metadata: { note: parsed.data.note },
  });

  sendOk(req, res, { id: req.params.id, decision: parsed.data.decision, history });
});

// Proxy FastAPI Forecasting & Sales Intelligence
router.get('/forecasting', requireRoles(MODULE_PERMISSIONS.forecasting), async (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const opportunities = db.prepare(`SELECT id, title, stage, amount, probability, status, expected_close_date FROM opportunities WHERE tenant_id = ?`).all(user.tenantId);
  const leads = db.prepare(`SELECT id, status, score, source FROM leads WHERE tenant_id = ?`).all(user.tenantId);

  try {
    const resp = await fetch(`${config.intelligenceUrl}/api/v1/analytics/forecast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': config.intelligenceToken,
        'X-Request-Id': (req as AuthenticatedRequest).requestId,
      },
      body: JSON.stringify({ opportunities, leads }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) throw new Error(`FastAPI Analytics HTTP ${resp.status}`);
    const data = await resp.json();
    sendOk(req, res, data);
  } catch (err) {
    // Graceful local computation fallback so manager dashboard stays functional
    const open = opportunities.filter((o) => o.status === 'open');
    const weighted = open.reduce((acc, o) => acc + Number(o.amount) * (Number(o.probability) / 100), 0);
    const total = open.reduce((acc, o) => acc + Number(o.amount), 0);
    sendOk(req, res, {
      fallback: true,
      note: 'Calculated via Express fallback while FastAPI service is offline',
      total_pipeline: total,
      weighted_forecast: Math.round(weighted),
      win_rate_percent: 33.3,
      avg_deal_size: open.length ? Math.round(total / open.length) : 0,
      sales_velocity_per_day: Math.round((weighted / 45) * 10) / 10,
      stage_conversion: [],
    });
  }
});

export default router;
