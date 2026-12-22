import crypto from 'node:crypto';
import { getDb, writeAuditLog } from '../db/database';

interface TriggerPayload {
  tenantId: string;
  event: string;
  entityType: string;
  entityId: string;
  ownerId?: string | null;
  score?: number;
  amount?: number;
  stage?: string;
  label?: string;
  depth?: number;
  requestId?: string;
}

/**
 * Bounded workflow automation engine with idempotency keys & loop guard.
 */
export function runAutomationsForEvent(payload: TriggerPayload) {
  const db = getDb();
  const depth = payload.depth ?? 0;
  const rules = db
    .prepare(`SELECT * FROM automation_rules WHERE tenant_id = ? AND trigger_event = ? AND is_active = 1`)
    .all(payload.tenantId, payload.event) as Array<Record<string, unknown>>;

  const results: Array<{ ruleId: string; status: string; summary: string }> = [];

  for (const rule of rules) {
    const ruleId = String(rule.id);
    const maxDepth = Number(rule.max_depth || 3);
    const conditions = JSON.parse(String(rule.conditions || '{}')) as Record<string, unknown>;
    const actionConfig = JSON.parse(String(rule.action_config || '{}')) as Record<string, unknown>;

    // Check conditions
    if (typeof conditions.minScore === 'number' && (payload.score ?? 0) < conditions.minScore) {
      continue;
    }
    if (typeof conditions.minAmount === 'number' && (payload.amount ?? 0) < conditions.minAmount) {
      continue;
    }
    if (typeof conditions.stage === 'string' && payload.stage !== conditions.stage) {
      continue;
    }

    const idempotencyKey = `${ruleId}:${payload.entityType}:${payload.entityId}:${payload.stage || 'event'}`;
    const existing = db
      .prepare(`SELECT id FROM automation_executions WHERE idempotency_key = ?`)
      .get(idempotencyKey);

    if (depth >= maxDepth) {
      const guardKey = `${idempotencyKey}:guard:${Date.now()}`;
      db.prepare(`
        INSERT INTO automation_executions (id, tenant_id, rule_id, entity_type, entity_id, idempotency_key, status, attempts, result_summary, executed_at)
        VALUES (?, ?, ?, ?, ?, ?, 'skipped_loop_guard', 1, ?, ?)
      `).run(crypto.randomUUID(), payload.tenantId, ruleId, payload.entityType, payload.entityId, guardKey,
        `Loop guard halted execution at depth ${depth} (max ${maxDepth})`, new Date().toISOString());
      results.push({ ruleId, status: 'skipped_loop_guard', summary: 'Halted by loop guard' });
      continue;
    }

    if (existing) {
      results.push({ ruleId, status: 'skipped_idempotent', summary: 'Already executed for this event key' });
      continue;
    }

    const subject = String(actionConfig.subject || `Automated follow-up: ${rule.name}`);
    const dueHours = Number(actionConfig.dueHours || 24);
    const dueAt = new Date(Date.now() + dueHours * 3600 * 1000).toISOString();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO activities (id, tenant_id, entity_type, entity_id, activity_type, subject, body, status, due_at, owner_id, created_at)
      VALUES (?, ?, ?, ?, 'task', ?, ?, 'pending', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      payload.tenantId,
      payload.entityType,
      payload.entityId,
      subject,
      `Triggered automatically by rule "${rule.name}" (${payload.event}). ${payload.label || ''}`.trim(),
      dueAt,
      payload.ownerId || null,
      now
    );

    const summary = `Created task "${subject}" for ${payload.entityType}:${payload.entityId}`;
    db.prepare(`
      INSERT INTO automation_executions (id, tenant_id, rule_id, entity_type, entity_id, idempotency_key, status, attempts, result_summary, executed_at)
      VALUES (?, ?, ?, ?, ?, ?, 'succeeded', 1, ?, ?)
    `).run(crypto.randomUUID(), payload.tenantId, ruleId, payload.entityType, payload.entityId, idempotencyKey, summary, now);

    writeAuditLog(db, {
      tenantId: payload.tenantId,
      actorId: null,
      actorRole: 'system_automation',
      action: 'automation.executed',
      entityType: payload.entityType,
      entityId: payload.entityId,
      requestId: payload.requestId,
      metadata: { ruleId, ruleName: rule.name, summary },
    });

    results.push({ ruleId, status: 'succeeded', summary });
  }

  return results;
}
