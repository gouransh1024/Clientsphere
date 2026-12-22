import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { MODULE_PERMISSIONS } from '../config';
import { AuthenticatedRequest, requireAuth, requireRoles, sendError, sendOk } from '../middleware';
import { runAutomationsForEvent } from '../services/automationService';

const router = Router();
router.use(requireAuth);

// --- Dashboard Summary (Role-scoped metrics) ---
router.get('/dashboard', (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const user = authReq.user!;
  const db = getDb();

  const leadsRow = db.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'qualified' THEN 1 ELSE 0 END) AS qualified FROM leads WHERE tenant_id = ?`).get(user.tenantId) as Record<string, number>;
  const contactsRow = db.prepare(`SELECT COUNT(*) AS total FROM contacts WHERE tenant_id = ?`).get(user.tenantId) as Record<string, number>;
  const companiesRow = db.prepare(`SELECT COUNT(*) AS total FROM companies WHERE tenant_id = ?`).get(user.tenantId) as Record<string, number>;

  let oppSql = `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS pipelineValue, COALESCE(SUM(amount * probability / 100.0), 0) AS weightedValue FROM opportunities WHERE tenant_id = ? AND status = 'open'`;
  const oppParams: unknown[] = [user.tenantId];
  if (user.role === 'sales_rep') {
    oppSql += ` AND (owner_id = ? OR id IN (SELECT opportunity_id FROM opportunity_team_members WHERE user_id = ?))`;
    oppParams.push(user.sub, user.sub);
  }
  const oppsRow = db.prepare(oppSql).get(...oppParams) as Record<string, number>;

  const wonRow = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS wonValue, COUNT(*) AS wonCount FROM opportunities WHERE tenant_id = ? AND status = 'won'`).get(user.tenantId) as Record<string, number>;
  const actRow = db.prepare(`SELECT COUNT(*) AS pending FROM activities WHERE tenant_id = ? AND status IN ('pending', 'in_progress')`).get(user.tenantId) as Record<string, number>;
  const pendingApprovals = MODULE_PERMISSIONS.aiApprovals.includes(user.role)
    ? (db.prepare(`SELECT COUNT(*) AS cnt FROM agent_checkpoints WHERE tenant_id = ? AND approval_status = 'pending'`).get(user.tenantId) as Record<string, number>).cnt
    : 0;

  const recentActivities = db.prepare(`
    SELECT a.*, u.full_name AS owner_name FROM activities a
    LEFT JOIN users u ON u.id = a.owner_id
    WHERE a.tenant_id = ?
    ORDER BY a.created_at DESC LIMIT 6
  `).all(user.tenantId);

  const stageBreakdown = MODULE_PERMISSIONS.opportunities.includes(user.role)
    ? db.prepare(`
        SELECT stage, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS totalAmount
        FROM opportunities WHERE tenant_id = ?
        GROUP BY stage
      `).all(user.tenantId)
    : [];

  sendOk(req, res, {
    role: user.role,
    kpis: {
      totalLeads: Number(leadsRow.total || 0),
      qualifiedLeads: Number(leadsRow.qualified || 0),
      totalContacts: Number(contactsRow.total || 0),
      totalCompanies: Number(companiesRow.total || 0),
      openDeals: MODULE_PERMISSIONS.opportunities.includes(user.role) ? Number(oppsRow.count || 0) : null,
      pipelineValue: MODULE_PERMISSIONS.opportunities.includes(user.role) ? Number(oppsRow.pipelineValue || 0) : null,
      weightedForecast: MODULE_PERMISSIONS.forecasting.includes(user.role) ? Math.round(Number(oppsRow.weightedValue || 0)) : null,
      wonValue: MODULE_PERMISSIONS.opportunities.includes(user.role) ? Number(wonRow.wonValue || 0) : null,
      pendingTasks: Number(actRow.pending || 0),
      pendingApprovals: Number(pendingApprovals || 0),
    },
    stageBreakdown,
    recentActivities,
  });
});

// --- LEADS ---
const createLeadSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  companyName: z.string().max(120).optional().nullable(),
  source: z.string().min(1).max(50).default('web_form'),
  score: z.number().int().min(0).max(100).optional(),
});

router.get('/leads', requireRoles(MODULE_PERMISSIONS.leads), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let sql = `SELECT l.*, u.full_name AS owner_name FROM leads l LEFT JOIN users u ON u.id = l.owner_id WHERE l.tenant_id = ?`;
  const params: unknown[] = [user.tenantId];

  if (user.role === 'sales_rep') {
    sql += ` AND (l.owner_id = ? OR l.team_id = ?)`;
    params.push(user.sub, user.teamId || '');
  }
  if (statusFilter) {
    sql += ` AND l.status = ?`;
    params.push(statusFilter);
  }
  if (search) {
    sql += ` AND (LOWER(l.first_name || ' ' || l.last_name) LIKE ? OR LOWER(l.email) LIKE ? OR LOWER(COALESCE(l.company_name,'')) LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  sql += ` ORDER BY l.score DESC, l.created_at DESC`;

  const rows = db.prepare(sql).all(...params).map((r) => ({
    ...r,
    score_factors: JSON.parse(String(r.score_factors || '[]')),
  }));
  sendOk(req, res, rows, 200, { total: rows.length });
});

router.post('/leads', requireRoles(MODULE_PERMISSIONS.leadsWrite), (req, res) => {
  const parsed = createLeadSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid lead data', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const emailNorm = parsed.data.email.trim().toLowerCase();

  const dup = db.prepare(`SELECT id, first_name, last_name FROM leads WHERE tenant_id = ? AND dedup_key = ?`).get(user.tenantId, emailNorm);
  if (dup) {
    sendError(req, res, 409, 'DUPLICATE_LEAD', `A lead with email '${emailNorm}' already exists.`, { existingId: dup.id });
    return;
  }

  // Deterministic explainable lead scoring
  const freeDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
  const domain = emailNorm.split('@')[1] || '';
  const factors: Array<{ factor: string; delta: number }> = [];
  let computedScore = 40;
  if (!freeDomains.includes(domain)) {
    factors.push({ factor: 'Corporate email domain', delta: 20 });
    computedScore += 20;
  } else {
    factors.push({ factor: 'Free email provider penalty', delta: -10 });
    computedScore -= 10;
  }
  if (parsed.data.companyName && parsed.data.companyName.trim().length > 2) {
    factors.push({ factor: 'Company name provided', delta: 15 });
    computedScore += 15;
  }
  if (parsed.data.source === 'partner_referral') {
    factors.push({ factor: 'Partner referral source', delta: 20 });
    computedScore += 20;
  } else if (parsed.data.source === 'web_form' || parsed.data.source === 'inbound_api') {
    factors.push({ factor: 'Inbound intent signal', delta: 12 });
    computedScore += 12;
  }
  const finalScore = Math.max(0, Math.min(100, parsed.data.score ?? computedScore));
  const id = `ld-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO leads (id, tenant_id, first_name, last_name, email, phone, company_name, source, status, score, score_factors, owner_id, team_id, dedup_key, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    id, user.tenantId, parsed.data.firstName, parsed.data.lastName, emailNorm,
    parsed.data.phone || null, parsed.data.companyName || null, parsed.data.source,
    finalScore, JSON.stringify(factors), user.sub, user.teamId, emailNorm, now, now
  );

  const automationResults = runAutomationsForEvent({
    tenantId: user.tenantId,
    event: 'lead.created',
    entityType: 'lead',
    entityId: id,
    ownerId: user.sub,
    score: finalScore,
    label: `Lead ${parsed.data.firstName} ${parsed.data.lastName} (score ${finalScore})`,
    requestId: (req as AuthenticatedRequest).requestId,
  });

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'lead.created', entityType: 'lead', entityId: id,
    requestId: (req as AuthenticatedRequest).requestId, metadata: { score: finalScore },
  });

  const created = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(id)!;
  sendOk(req, res, { ...created, score_factors: factors, automationResults }, 201);
});

router.patch('/leads/:id', requireRoles(MODULE_PERMISSIONS.leadsWrite), (req, res) => {
  const schema = z.object({
    status: z.enum(['new', 'contacted', 'qualified', 'unqualified', 'converted']).optional(),
    score: z.number().int().min(0).max(100).optional(),
    version: z.number().int().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid update payload (version is required for optimistic locking)', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const lead = db.prepare(`SELECT * FROM leads WHERE id = ? AND tenant_id = ?`).get(req.params.id, user.tenantId);
  if (!lead) {
    sendError(req, res, 404, 'NOT_FOUND', 'Lead not found');
    return;
  }
  if (Number(lead.version) !== parsed.data.version) {
    sendError(req, res, 409, 'VERSION_CONFLICT', 'Lead was modified by another user. Refresh and retry.', {
      currentVersion: lead.version, providedVersion: parsed.data.version,
    });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`UPDATE leads SET status = ?, score = ?, version = version + 1, updated_at = ? WHERE id = ? AND tenant_id = ?`)
    .run(parsed.data.status ?? lead.status, parsed.data.score ?? lead.score, now, req.params.id, user.tenantId);

  const updated = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(req.params.id)!;
  sendOk(req, res, { ...updated, score_factors: JSON.parse(String(updated.score_factors || '[]')) });
});

router.delete('/leads/:id', requireRoles(MODULE_PERMISSIONS.leadsDelete), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const result = db.prepare(`DELETE FROM leads WHERE id = ? AND tenant_id = ?`).run(req.params.id, user.tenantId);
  if (result.changes === 0) {
    sendError(req, res, 404, 'NOT_FOUND', 'Lead not found');
    return;
  }
  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'lead.deleted', entityType: 'lead', entityId: String(req.params.id),
    requestId: (req as AuthenticatedRequest).requestId,
  });
  sendOk(req, res, { deleted: true, id: req.params.id });
});

// --- COMPANIES ---
router.get('/companies', requireRoles(MODULE_PERMISSIONS.companies), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rows = db.prepare(`
    SELECT c.*, u.full_name AS owner_name,
      (SELECT COUNT(*) FROM contact_companies cc WHERE cc.company_id = c.id) AS contact_count,
      (SELECT COUNT(*) FROM opportunities o WHERE o.company_id = c.id) AS deal_count
    FROM companies c
    LEFT JOIN users u ON u.id = c.owner_id
    WHERE c.tenant_id = ?
    ORDER BY c.annual_revenue DESC
  `).all(user.tenantId).map((r) => ({ ...r, custom_fields: JSON.parse(String(r.custom_fields || '{}')) }));
  sendOk(req, res, rows, 200, { total: rows.length });
});

router.post('/companies', requireRoles(MODULE_PERMISSIONS.companiesWrite), (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120),
    domain: z.string().max(120).optional(),
    industry: z.string().max(80).optional(),
    sizeBand: z.string().max(40).optional(),
    annualRevenue: z.number().min(0).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid company input', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const id = `co-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const dedupKey = (parsed.data.domain || parsed.data.name).trim().toLowerCase();
  db.prepare(`
    INSERT INTO companies (id, tenant_id, name, domain, industry, size_band, annual_revenue, health_score, owner_id, dedup_key, custom_fields, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 85, ?, ?, '{}', 1, ?, ?)
  `).run(id, user.tenantId, parsed.data.name, parsed.data.domain || null, parsed.data.industry || 'Technology', parsed.data.sizeBand || '50-200', parsed.data.annualRevenue || 0, user.sub, dedupKey, now, now);
  sendOk(req, res, db.prepare(`SELECT * FROM companies WHERE id = ?`).get(id), 201);
});

// --- CONTACTS & MANY-TO-MANY RELATIONSHIPS ---
router.get('/contacts', requireRoles(MODULE_PERMISSIONS.contacts), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const contacts = db.prepare(`
    SELECT c.*, u.full_name AS owner_name FROM contacts c
    LEFT JOIN users u ON u.id = c.owner_id
    WHERE c.tenant_id = ?
    ORDER BY c.created_at DESC
  `).all(user.tenantId);

  const links = db.prepare(`
    SELECT cc.id, cc.contact_id, cc.company_id, cc.relationship_role, cc.is_primary, co.name AS company_name, co.industry
    FROM contact_companies cc
    JOIN companies co ON co.id = cc.company_id
    WHERE cc.tenant_id = ?
  `).all(user.tenantId);

  const enriched = contacts.map((c) => ({
    ...c,
    companies: links.filter((l) => l.contact_id === c.id),
  }));
  sendOk(req, res, enriched, 200, { total: enriched.length });
});

router.post('/contacts', requireRoles(MODULE_PERMISSIONS.contactsWrite), (req, res) => {
  const schema = z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    phone: z.string().optional(),
    jobTitle: z.string().optional(),
    companyId: z.string().optional(),
    relationshipRole: z.string().default('Stakeholder'),
    emailConsent: z.boolean().default(true),
    callConsent: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid contact payload', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const emailNorm = parsed.data.email.trim().toLowerCase();
  const existing = db.prepare(`SELECT id FROM contacts WHERE tenant_id = ? AND email = ?`).get(user.tenantId, emailNorm);
  if (existing) {
    sendError(req, res, 409, 'DUPLICATE_CONTACT', `Contact with email '${emailNorm}' already exists.`);
    return;
  }
  const id = `ct-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO contacts (id, tenant_id, first_name, last_name, email, phone, job_title, owner_id, team_id, email_consent, call_consent, dedup_key, custom_fields, version, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', 1, ?, ?)
    `).run(id, user.tenantId, parsed.data.firstName, parsed.data.lastName, emailNorm, parsed.data.phone || null, parsed.data.jobTitle || null, user.sub, user.teamId, parsed.data.emailConsent ? 1 : 0, parsed.data.callConsent ? 1 : 0, emailNorm, now, now);
    if (parsed.data.companyId) {
      db.prepare(`
        INSERT INTO contact_companies (id, tenant_id, contact_id, company_id, relationship_role, is_primary, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `).run(`cc-${crypto.randomUUID().slice(0, 8)}`, user.tenantId, id, parsed.data.companyId, parsed.data.relationshipRole, now);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  sendOk(req, res, db.prepare(`SELECT * FROM contacts WHERE id = ?`).get(id), 201);
});

// Link an existing contact to an additional company (M2M relationship integrity)
router.post('/contacts/:id/companies', requireRoles(MODULE_PERMISSIONS.contactsWrite), (req, res) => {
  const schema = z.object({
    companyId: z.string().min(1),
    relationshipRole: z.string().min(2).max(60).default('Advisor'),
    isPrimary: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'companyId and relationshipRole required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const existing = db.prepare(`SELECT id FROM contact_companies WHERE contact_id = ? AND company_id = ?`).get(req.params.id, parsed.data.companyId);
  if (existing) {
    sendError(req, res, 409, 'LINK_EXISTS', 'Contact is already linked to this company.');
    return;
  }
  const id = `cc-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO contact_companies (id, tenant_id, contact_id, company_id, relationship_role, is_primary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, user.tenantId, req.params.id, parsed.data.companyId, parsed.data.relationshipRole, parsed.data.isPrimary ? 1 : 0, new Date().toISOString());

  writeAuditLog(db, {
    tenantId: user.tenantId, actorId: user.sub, actorRole: user.role,
    action: 'contact.company_linked', entityType: 'contact', entityId: String(req.params.id),
    requestId: (req as AuthenticatedRequest).requestId, metadata: parsed.data,
  });
  sendOk(req, res, { id, contactId: req.params.id, ...parsed.data }, 201);
});

// --- ACTIVITIES ---
router.get('/activities', requireRoles(MODULE_PERMISSIONS.activities), (req, res) => {
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const rows = db.prepare(`
    SELECT a.*, u.full_name AS owner_name FROM activities a
    LEFT JOIN users u ON u.id = a.owner_id
    WHERE a.tenant_id = ?
    ORDER BY a.created_at DESC
  `).all(user.tenantId);
  sendOk(req, res, rows, 200, { total: rows.length });
});

router.post('/activities', requireRoles(MODULE_PERMISSIONS.activities), (req, res) => {
  const schema = z.object({
    entityType: z.enum(['lead', 'contact', 'company', 'opportunity']),
    entityId: z.string().min(1),
    activityType: z.enum(['call', 'email', 'meeting', 'task', 'note', 'followup']),
    subject: z.string().min(2).max(160),
    body: z.string().max(2000).default(''),
    status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).default('completed'),
    dueAt: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid activity payload', parsed.error.flatten());
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const id = `act-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO activities (id, tenant_id, entity_type, entity_id, activity_type, subject, body, status, due_at, owner_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, user.tenantId, parsed.data.entityType, parsed.data.entityId, parsed.data.activityType, parsed.data.subject, parsed.data.body, parsed.data.status, parsed.data.dueAt || null, user.sub, now);
  sendOk(req, res, db.prepare(`SELECT * FROM activities WHERE id = ?`).get(id), 201);
});

router.patch('/activities/:id', requireRoles(MODULE_PERMISSIONS.activities), (req, res) => {
  const schema = z.object({ status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Valid status required');
    return;
  }
  const user = (req as AuthenticatedRequest).user!;
  const db = getDb();
  const r = db.prepare(`UPDATE activities SET status = ? WHERE id = ? AND tenant_id = ?`).run(parsed.data.status, req.params.id, user.tenantId);
  if (r.changes === 0) {
    sendError(req, res, 404, 'NOT_FOUND', 'Activity not found');
    return;
  }
  sendOk(req, res, db.prepare(`SELECT * FROM activities WHERE id = ?`).get(req.params.id));
});

export default router;
