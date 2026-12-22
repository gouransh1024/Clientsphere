import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { MODULE_PERMISSIONS } from '../config';
import { AuthenticatedRequest, requireAuth, requireRoles, sendError, sendOk } from '../middleware';
import { runAutomationsForEvent } from '../services/automationService';

const router = Router();
router.use(requireAuth);

router.get('/automation/rules', requireRoles(MODULE_PERMISSIONS.automation), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rules = db.prepare(`SELECT * FROM automation_rules WHERE tenant_id = ? ORDER BY created_at DESC`).all(user.tenantId).map((r) => ({
    ...r,
    conditions: JSON.parse(String(r.conditions || '{}')),
    action_config: JSON.parse(String(r.action_config || '{}')),
  }));
  const executions = db.prepare(`
    SELECT e.*, r.name AS rule_name FROM automation_executions e
    JOIN automation_rules r ON r.id = e.rule_id
    WHERE e.tenant_id = ?
    ORDER BY e.executed_at DESC LIMIT 30
  `).all(user.tenantId);

  sendOk(req, res, { rules, executions });
});

router.post('/automation/rules', requireRoles(MODULE_PERMISSIONS.automationWrite), (req, res) => {
  const schema = z.object({
    name: z.string().min(3).max(100),
    description: z.string().max(300).default(''),
    triggerEvent: z.enum(['lead.created', 'opportunity.stage_changed']),
    conditions: z.record(z.unknown()).default({}),
    actionType: z.enum(['create_followup_task', 'assign_onboarding', 'send_sandbox_email']).default('create_followup_task'),
    actionConfig: z.record(z.unknown()).default({}),
    maxDepth: z.number().int().min(1).max(5).default(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid automation rule', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const id = `rule-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO automation_rules (id, tenant_id, name, description, trigger_event, conditions, action_type, action_config, max_depth, is_active, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(id, user.tenantId, parsed.data.name, parsed.data.description, parsed.data.triggerEvent,
    JSON.stringify(parsed.data.conditions), parsed.data.actionType, JSON.stringify(parsed.data.actionConfig), parsed.data.maxDepth, user.sub, now);

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'automation.rule_created', entityType: 'automation_rule', entityId: id,
    requestId: (req as AuthenticatedRequest).requestId,
  });
  sendOk(req, res, db.prepare(`SELECT * FROM automation_rules WHERE id = ?`).get(id), 201);
});

router.patch('/automation/rules/:id/toggle', requireRoles(MODULE_PERMISSIONS.automationWrite), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rule = db.prepare(`SELECT * FROM automation_rules WHERE id = ? AND tenant_id = ?`).get(req.params.id, user.tenantId);
  if (!rule) {
    sendError(req, res, 404, 'NOT_FOUND', 'Rule not found');
    return;
  }
  const next = rule.is_active ? 0 : 1;
  db.prepare(`UPDATE automation_rules SET is_active = ? WHERE id = ?`).run(next, req.params.id);
  sendOk(req, res, { id: req.params.id, isActive: Boolean(next) });
});

// Test/simulate automation trigger (including loop guard demo)
router.post('/automation/simulate', requireRoles(MODULE_PERMISSIONS.automation), (req, res) => {
  const schema = z.object({
    event: z.enum(['lead.created', 'opportunity.stage_changed']),
    score: z.number().optional(),
    amount: z.number().optional(),
    stage: z.string().optional(),
    depth: z.number().int().min(0).max(5).default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid simulation payload');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const results = runAutomationsForEvent({
    tenantId: user.tenantId,
    event: parsed.data.event,
    entityType: parsed.data.event.startsWith('lead') ? 'lead' : 'opportunity',
    entityId: `sim-${crypto.randomUUID().slice(0, 6)}`,
    ownerId: user.sub,
    score: parsed.data.score,
    amount: parsed.data.amount,
    stage: parsed.data.stage,
    depth: parsed.data.depth,
    label: 'Simulated test trigger',
    requestId: (req as AuthenticatedRequest).requestId,
  });
  sendOk(req, res, { simulated: true, results });
});

export default router;
