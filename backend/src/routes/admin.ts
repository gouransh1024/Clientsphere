import { Router } from 'express';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { MODULE_PERMISSIONS, ROLE_LABELS, UserRole } from '../config';
import { AuthenticatedRequest, requireAuth, requireRoles, sendError, sendOk } from '../middleware';

const router = Router();
router.use(requireAuth);

// Users directory (basic list for assignment dropdowns - safe fields only)
router.get('/team-directory', (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rows = db.prepare(`SELECT id, full_name, role, title, team_id FROM users WHERE tenant_id = ? AND is_active = 1`).all(user.tenantId);
  sendOk(req, res, rows);
});

// ADMIN ONLY endpoints (strictly blocked with 403 for all non-admin roles!)
router.get('/admin/users', requireRoles(MODULE_PERMISSIONS.adminPanel), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const users = db.prepare(`
    SELECT u.id, u.email, u.full_name, u.role, u.title, u.is_active, u.last_login_at, u.created_at, t.name AS team_name
    FROM users u LEFT JOIN teams t ON t.id = u.team_id
    WHERE u.tenant_id = ? ORDER BY u.role ASC, u.full_name ASC
  `).all(user.tenantId).map((u) => ({
    ...u,
    role_label: ROLE_LABELS[String(u.role) as UserRole],
  }));
  sendOk(req, res, { users, permissionsMatrix: MODULE_PERMISSIONS });
});

router.patch('/admin/users/:id/role', requireRoles(MODULE_PERMISSIONS.adminPanel), (req, res) => {
  const schema = z.object({
    role: z.enum(['admin', 'sales_manager', 'sales_rep', 'marketing', 'support']),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Valid role required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const target = db.prepare(`SELECT * FROM users WHERE id = ? AND tenant_id = ?`).get(req.params.id, user.tenantId);
  if (!target) {
    sendError(req, res, 404, 'NOT_FOUND', 'User not found');
    return;
  }
  db.prepare(`UPDATE users SET role = ?, is_active = ? WHERE id = ?`)
    .run(parsed.data.role, parsed.data.isActive !== undefined ? (parsed.data.isActive ? 1 : 0) : target.is_active, req.params.id);

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'admin.user_role_updated', entityType: 'user', entityId: String(req.params.id),
    requestId: (req as AuthenticatedRequest).requestId,
    metadata: { from: target.role, to: parsed.data.role, isActive: parsed.data.isActive },
  });
  sendOk(req, res, { id: req.params.id, role: parsed.data.role });
});

router.get('/admin/audit-logs', requireRoles(MODULE_PERMISSIONS.auditLogs), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const logs = db.prepare(`
    SELECT a.*, u.full_name AS actor_name FROM audit_logs a
    LEFT JOIN users u ON u.id = a.actor_id
    WHERE a.tenant_id = ?
    ORDER BY a.created_at DESC LIMIT 80
  `).all(user.tenantId).map((l) => ({ ...l, metadata: JSON.parse(String(l.metadata || '{}')) }));
  sendOk(req, res, logs);
});

router.get('/admin/feature-flags', requireRoles(MODULE_PERMISSIONS.featureFlags), (req, res) => {
  const db = getDb();
  const flags = db.prepare(`SELECT * FROM feature_flags ORDER BY key ASC`).all();
  sendOk(req, res, flags);
});

router.patch('/admin/feature-flags/:key', requireRoles(MODULE_PERMISSIONS.featureFlags), (req, res) => {
  const schema = z.object({ enabled: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Boolean enabled flag required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const r = db.prepare(`UPDATE feature_flags SET enabled = ?, updated_by = ?, updated_at = ? WHERE key = ?`)
    .run(parsed.data.enabled ? 1 : 0, user.sub, new Date().toISOString(), req.params.key);
  if (r.changes === 0) {
    sendError(req, res, 404, 'NOT_FOUND', 'Feature flag not found');
    return;
  }
  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'admin.feature_flag_toggled', entityType: 'feature_flag', entityId: String(req.params.key),
    requestId: (req as AuthenticatedRequest).requestId, metadata: { enabled: parsed.data.enabled },
  });
  sendOk(req, res, { key: req.params.key, enabled: parsed.data.enabled });
});

router.get('/admin/ai-telemetry', requireRoles(MODULE_PERMISSIONS.adminPanel), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const logs = db.prepare(`SELECT * FROM ai_request_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 40`).all(user.tenantId);
  const agg = db.prepare(`
    SELECT COUNT(*) AS total, COALESCE(AVG(latency_ms), 0) AS avgLatency, COALESCE(SUM(tokens_used), 0) AS totalTokens
    FROM ai_request_logs WHERE tenant_id = ?
  `).get(user.tenantId);
  sendOk(req, res, { summary: agg, logs });
});

export default router;
