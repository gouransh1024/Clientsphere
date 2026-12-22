import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { MODULE_PERMISSIONS } from '../config';
import { AuthenticatedRequest, requireAuth, requireRoles, sendError, sendOk } from '../middleware';
import { runAutomationsForEvent } from '../services/automationService';

const router = Router();
router.use(requireAuth);

router.get('/pipelines', requireRoles(MODULE_PERMISSIONS.opportunities), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM pipelines WHERE tenant_id = ?`).all(user.tenantId).map((p) => ({
    ...p,
    stages: JSON.parse(String(p.stages || '[]')),
  }));
  sendOk(req, res, rows);
});

router.get('/opportunities', requireRoles(MODULE_PERMISSIONS.opportunities), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();

  let sql = `
    SELECT o.*, co.name AS company_name, u.full_name AS owner_name,
      (ct.first_name || ' ' || ct.last_name) AS contact_name
    FROM opportunities o
    LEFT JOIN companies co ON co.id = o.company_id
    LEFT JOIN contacts ct ON ct.id = o.primary_contact_id
    LEFT JOIN users u ON u.id = o.owner_id
    WHERE o.tenant_id = ?
  `;
  const params: unknown[] = [user.tenantId];

  // Team/ownership visibility rule: sales_rep sees deals they own OR collaborate on
  if (user.role === 'sales_rep') {
    sql += ` AND (o.owner_id = ? OR o.id IN (SELECT opportunity_id FROM opportunity_team_members WHERE user_id = ?))`;
    params.push(user.sub, user.sub);
  }
  sql += ` ORDER BY o.amount DESC`;

  const opps = db.prepare(sql).all(...params);
  const members = db.prepare(`
    SELECT otm.*, u.full_name, u.email, u.role FROM opportunity_team_members otm
    JOIN users u ON u.id = otm.user_id
  `).all();

  const enriched = opps.map((o) => ({
    ...o,
    team_members: members.filter((m) => m.opportunity_id === o.id),
  }));
  sendOk(req, res, enriched, 200, { total: enriched.length });
});

router.post('/opportunities', requireRoles(MODULE_PERMISSIONS.opportunitiesWrite), (req, res) => {
  const schema = z.object({
    title: z.string().min(3).max(160),
    companyId: z.string().optional().nullable(),
    primaryContactId: z.string().optional().nullable(),
    stage: z.enum(['qualification', 'discovery', 'proposal', 'negotiation', 'closed_won', 'closed_lost']).default('qualification'),
    amount: z.number().min(0),
    expectedCloseDate: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid opportunity payload', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const pipe = db.prepare(`SELECT id FROM pipelines WHERE tenant_id = ? AND is_default = 1 LIMIT 1`).get(user.tenantId) as { id: string } | undefined;
  const probMap: Record<string, number> = {
    qualification: 20, discovery: 40, proposal: 65, negotiation: 85, closed_won: 100, closed_lost: 0,
  };
  const status = parsed.data.stage === 'closed_won' ? 'won' : parsed.data.stage === 'closed_lost' ? 'lost' : 'open';
  const id = `opp-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO opportunities (id, tenant_id, pipeline_id, company_id, primary_contact_id, title, stage, amount, probability, expected_close_date, owner_id, team_id, status, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(id, user.tenantId, pipe?.id || 'pipe-enterprise', parsed.data.companyId || null, parsed.data.primaryContactId || null,
      parsed.data.title, parsed.data.stage, parsed.data.amount, probMap[parsed.data.stage] ?? 20, parsed.data.expectedCloseDate || null,
      user.sub, user.teamId, status, now, now);

    db.prepare(`
      INSERT INTO opportunity_team_members (id, opportunity_id, user_id, member_role, split_percent, added_at)
      VALUES (?, ?, ?, 'owner', 100, ?)
    `).run(`otm-${crypto.randomUUID().slice(0, 8)}`, id, user.sub, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'opportunity.created', entityType: 'opportunity', entityId: id,
    requestId: (req as AuthenticatedRequest).requestId, metadata: { amount: parsed.data.amount, stage: parsed.data.stage },
  });
  sendOk(req, res, db.prepare(`SELECT * FROM opportunities WHERE id = ?`).get(id), 201);
});

router.patch('/opportunities/:id/stage', requireRoles(MODULE_PERMISSIONS.opportunitiesWrite), (req, res) => {
  const schema = z.object({
    stage: z.enum(['qualification', 'discovery', 'proposal', 'negotiation', 'closed_won', 'closed_lost']),
    version: z.number().int().min(1).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Valid stage is required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const opp = db.prepare(`SELECT * FROM opportunities WHERE id = ? AND tenant_id = ?`).get(req.params.id, user.tenantId);
  if (!opp) {
    sendError(req, res, 404, 'NOT_FOUND', 'Opportunity not found');
    return;
  }
  if (parsed.data.version !== undefined && Number(opp.version) !== parsed.data.version) {
    sendError(req, res, 409, 'VERSION_CONFLICT', 'Opportunity was updated concurrently by another user. Refresh and retry.', {
      currentVersion: opp.version,
    });
    return;
  }
  const probMap: Record<string, number> = {
    qualification: 20, discovery: 40, proposal: 65, negotiation: 85, closed_won: 100, closed_lost: 0,
  };
  const status = parsed.data.stage === 'closed_won' ? 'won' : parsed.data.stage === 'closed_lost' ? 'lost' : 'open';
  const now = new Date().toISOString();

  db.prepare(`UPDATE opportunities SET stage = ?, probability = ?, status = ?, version = version + 1, updated_at = ? WHERE id = ? AND tenant_id = ?`)
    .run(parsed.data.stage, probMap[parsed.data.stage] ?? 20, status, now, req.params.id, user.tenantId);

  const automationResults = runAutomationsForEvent({
    tenantId: user.tenantId,
    event: 'opportunity.stage_changed',
    entityType: 'opportunity',
    entityId: String(req.params.id),
    ownerId: opp.owner_id ? String(opp.owner_id) : user.sub,
    amount: Number(opp.amount),
    stage: parsed.data.stage,
    label: `Deal "${opp.title}" moved to ${parsed.data.stage}`,
    requestId: (req as AuthenticatedRequest).requestId,
  });

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'opportunity.stage_changed', entityType: 'opportunity', entityId: String(req.params.id),
    requestId: (req as AuthenticatedRequest).requestId,
    metadata: { from: opp.stage, to: parsed.data.stage, automationCount: automationResults.length },
  });

  sendOk(req, res, {
    opportunity: db.prepare(`SELECT * FROM opportunities WHERE id = ?`).get(req.params.id),
    automationResults,
  });
});

// Add collaborator to opportunity team
router.post('/opportunities/:id/team', requireRoles(MODULE_PERMISSIONS.opportunitiesWrite), (req, res) => {
  const schema = z.object({
    userId: z.string().min(1),
    memberRole: z.enum(['collaborator', 'specialist', 'executive_sponsor']).default('collaborator'),
    splitPercent: z.number().int().min(0).max(100).default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Valid team member payload required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const id = `otm-${crypto.randomUUID().slice(0, 8)}`;
  try {
    db.prepare(`
      INSERT INTO opportunity_team_members (id, opportunity_id, user_id, member_role, split_percent, added_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, req.params.id, parsed.data.userId, parsed.data.memberRole, parsed.data.splitPercent, new Date().toISOString());
  } catch {
    sendError(req, res, 409, 'ALREADY_MEMBER', 'User is already part of this opportunity team.');
    return;
  }
  sendOk(req, res, { id, opportunityId: req.params.id, ...parsed.data }, 201);
});

export default router;
