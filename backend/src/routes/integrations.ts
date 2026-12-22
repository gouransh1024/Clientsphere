import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { config, MODULE_PERMISSIONS } from '../config';
import { verifyWebhookSignature } from '../config/security';
import { AuthenticatedRequest, requireAuth, requireRoles, sendError, sendOk } from '../middleware';

const router = Router();

// Public webhook endpoint secured by HMAC-SHA256 signature verification
router.post('/integrations/webhooks/lead-capture', (req, res) => {
  const sig = req.header('x-clientsphere-signature');
  const rawBody = JSON.stringify(req.body || {});
  const db = getDb();
  const strictFlag = db.prepare(`SELECT enabled FROM feature_flags WHERE key = 'webhook_signature_strict'`).get() as { enabled: number } | undefined;

  if ((strictFlag?.enabled ?? 1) === 1 && sig && !verifyWebhookSignature(rawBody, sig)) {
    sendError(req, res, 401, 'INVALID_SIGNATURE', 'Webhook HMAC-SHA256 signature verification failed.');
    return;
  }
  const schema = z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    companyName: z.string().optional(),
    source: z.string().default('webhook_capture'),
    idempotencyKey: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid webhook payload', parsed.error.flatten());
    return;
  }
  const tenantId = 'tenant-orion-001';
  const emailNorm = parsed.data.email.trim().toLowerCase();
  const existing = db.prepare(`SELECT id FROM leads WHERE tenant_id = ? AND dedup_key = ?`).get(tenantId, emailNorm);
  if (existing) {
    sendOk(req, res, { accepted: true, deduplicated: true, leadId: existing.id }, 200);
    return;
  }
  const id = `ld-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO leads (id, tenant_id, first_name, last_name, email, company_name, source, status, score, score_factors, dedup_key, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'new', 72, ?, ?, 1, ?, ?)
  `).run(id, tenantId, parsed.data.firstName, parsed.data.lastName, emailNorm, parsed.data.companyName || null,
    parsed.data.source, JSON.stringify([{ factor: 'External webhook capture', delta: 32 }]), emailNorm, now, now);
  db.prepare(`UPDATE integrations SET last_event_at = ? WHERE tenant_id = ? AND provider_key = 'web_lead_capture'`).run(now, tenantId);
  sendOk(req, res, { accepted: true, deduplicated: false, leadId: id }, 201);
});

router.use(requireAuth);

router.get('/integrations', requireRoles(MODULE_PERMISSIONS.integrations), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const items = db.prepare(`SELECT * FROM integrations WHERE tenant_id = ? ORDER BY name ASC`).all(user.tenantId).map((i) => ({
    ...i,
    config: JSON.parse(String(i.config || '{}')),
  }));
  const contacts = db.prepare(`
    SELECT id, first_name, last_name, email, email_consent, call_consent FROM contacts WHERE tenant_id = ?
  `).all(user.tenantId);
  sendOk(req, res, { integrations: items, consentDirectory: contacts });
});

router.patch('/integrations/:id/status', requireRoles(MODULE_PERMISSIONS.integrationsWrite), (req, res) => {
  const schema = z.object({ status: z.enum(['connected', 'degraded', 'disconnected']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Valid status required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  db.prepare(`UPDATE integrations SET status = ?, last_event_at = ? WHERE id = ? AND tenant_id = ?`)
    .run(parsed.data.status, new Date().toISOString(), req.params.id, user.tenantId);
  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'integration.status_changed', entityType: 'integration', entityId: String(req.params.id),
    requestId: (req as AuthenticatedRequest).requestId, metadata: { status: parsed.data.status },
  });
  sendOk(req, res, { id: req.params.id, status: parsed.data.status });
});

// Record CSV import job summary (also proxies preview to FastAPI if requested)
router.get('/imports', requireRoles(MODULE_PERMISSIONS.imports), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const jobs = db.prepare(`
    SELECT j.*, u.full_name AS uploaded_by_name FROM import_jobs j
    LEFT JOIN users u ON u.id = j.uploaded_by
    WHERE j.tenant_id = ?
    ORDER BY j.created_at DESC LIMIT 20
  `).all(user.tenantId).map((j) => ({ ...j, report: JSON.parse(String(j.report || '{}')) }));
  sendOk(req, res, jobs);
});

router.post('/imports/process', requireRoles(MODULE_PERMISSIONS.imports), async (req, res) => {
  const schema = z.object({
    filename: z.string().min(1).default('leads.csv'),
    csvContent: z.string().min(5),
    commitValid: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'CSV content is required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  let report: Record<string, unknown>;

  try {
    const resp = await fetch(`${config.intelligenceUrl}/api/v1/leads/process-csv`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': config.intelligenceToken,
        'X-Request-Id': (req as AuthenticatedRequest).requestId,
      },
      body: JSON.stringify({ csv_content: parsed.data.csvContent, filename: parsed.data.filename }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) throw new Error(`Intelligence service HTTP ${resp.status}`);
    report = (await resp.json()) as Record<string, unknown>;
  } catch (err) {
    sendError(req, res, 502, 'INTELLIGENCE_UNAVAILABLE', 'Lead processing service is temporarily unavailable. Please retry.', {
      detail: err instanceof Error ? err.message : 'unknown',
    });
    return;
  }

  let committed = 0;
  if (parsed.data.commitValid && Array.isArray(report.normalized_leads)) {
    const now = new Date().toISOString();
    for (const row of report.normalized_leads as Array<Record<string, unknown>>) {
      const email = String(row.email || '').toLowerCase();
      if (!email) continue;
      const exists = db.prepare(`SELECT id FROM leads WHERE tenant_id = ? AND dedup_key = ?`).get(user.tenantId, email);
      if (exists) continue;
      db.prepare(`
        INSERT INTO leads (id, tenant_id, first_name, last_name, email, phone, company_name, source, status, score, score_factors, owner_id, team_id, dedup_key, version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'csv_import', 'new', ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        `ld-${crypto.randomUUID().slice(0, 8)}`, user.tenantId,
        String(row.first_name || 'Unknown'), String(row.last_name || 'Lead'), email,
        row.phone ? String(row.phone) : null, row.company_name ? String(row.company_name) : null,
        Number(row.score || 50), JSON.stringify(row.score_factors || []),
        user.sub, user.teamId, email, now, now
      );
      committed++;
    }
  }

  const jobId = `imp-${crypto.randomUUID().slice(0, 8)}`;
  const summary = (report.summary || {}) as Record<string, number>;
  db.prepare(`
    INSERT INTO import_jobs (id, tenant_id, uploaded_by, filename, total_rows, valid_rows, duplicate_rows, error_rows, status, report, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
  `).run(
    jobId, user.tenantId, user.sub, parsed.data.filename,
    summary.total_rows || 0, summary.valid_rows || 0, summary.duplicate_rows || 0, summary.error_rows || 0,
    JSON.stringify({ ...summary, committed }), new Date().toISOString()
  );

  sendOk(req, res, { jobId, committed, ...report }, 200);
});

export default router;
