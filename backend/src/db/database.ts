import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config';
import { hashPassword } from '../config/security';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

export interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
    get(...params: unknown[]): Record<string, unknown> | undefined;
    all(...params: unknown[]): Array<Record<string, unknown>>;
  };
  close(): void;
}

let dbInstance: SqliteDb | null = null;

export function getDb(): SqliteDb {
  if (dbInstance) return dbInstance;
  const dbPath = config.sqlitePath === ':memory:' ? ':memory:' : path.resolve(process.cwd(), config.sqlitePath);
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath) as SqliteDb;
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  initSchema(db);
  seedDatabase(db);
  dbInstance = db;
  return db;
}

export function resetDbForTest(): SqliteDb {
  if (dbInstance) {
    try { dbInstance.close(); } catch { /* ignore */ }
    dbInstance = null;
  }
  config.sqlitePath = ':memory:';
  return getDb();
}

function initSchema(db: SqliteDb) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      plan TEXT NOT NULL DEFAULT 'enterprise',
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      region TEXT NOT NULL DEFAULT 'Global',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'sales_manager', 'sales_rep', 'marketing', 'support')),
      title TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      revoked INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      domain TEXT,
      industry TEXT,
      size_band TEXT,
      annual_revenue REAL DEFAULT 0,
      health_score INTEGER DEFAULT 80,
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      dedup_key TEXT,
      custom_fields TEXT NOT NULL DEFAULT '{}',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      job_title TEXT,
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
      email_consent INTEGER NOT NULL DEFAULT 1,
      call_consent INTEGER NOT NULL DEFAULT 1,
      dedup_key TEXT,
      custom_fields TEXT NOT NULL DEFAULT '{}',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (tenant_id, email)
    );

    CREATE TABLE IF NOT EXISTS contact_companies (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      relationship_role TEXT NOT NULL DEFAULT 'Stakeholder',
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (contact_id, company_id)
    );

    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      company_name TEXT,
      source TEXT NOT NULL DEFAULT 'web_form',
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'unqualified', 'converted')),
      score INTEGER NOT NULL DEFAULT 0,
      score_factors TEXT NOT NULL DEFAULT '[]',
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
      dedup_key TEXT,
      converted_contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pipelines (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      stages TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      pipeline_id TEXT NOT NULL REFERENCES pipelines(id) ON DELETE RESTRICT,
      company_id TEXT REFERENCES companies(id) ON DELETE SET NULL,
      primary_contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      stage TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      probability INTEGER NOT NULL DEFAULT 20,
      expected_close_date TEXT,
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost')),
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunity_team_members (
      id TEXT PRIMARY KEY,
      opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      member_role TEXT NOT NULL DEFAULT 'collaborator',
      split_percent INTEGER NOT NULL DEFAULT 0,
      added_at TEXT NOT NULL,
      UNIQUE (opportunity_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      activity_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'completed',
      due_at TEXT,
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS automation_rules (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      trigger_event TEXT NOT NULL,
      conditions TEXT NOT NULL DEFAULT '{}',
      action_type TEXT NOT NULL,
      action_config TEXT NOT NULL DEFAULT '{}',
      max_depth INTEGER NOT NULL DEFAULT 3,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS automation_executions (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 1,
      error_message TEXT,
      result_summary TEXT,
      executed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integrations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      provider_key TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'connected',
      config TEXT NOT NULL DEFAULT '{}',
      last_event_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (tenant_id, provider_key)
    );

    CREATE TABLE IF NOT EXISTS import_jobs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      filename TEXT NOT NULL,
      total_rows INTEGER NOT NULL DEFAULT 0,
      valid_rows INTEGER NOT NULL DEFAULT 0,
      duplicate_rows INTEGER NOT NULL DEFAULT 0,
      error_rows INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'completed',
      report TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_documents (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      access_scope TEXT NOT NULL DEFAULT 'sales_team',
      allowed_roles TEXT NOT NULL,
      embedding_version TEXT NOT NULL DEFAULT 'mock-embed-v1',
      is_revoked INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE (tenant_id, source_type, source_id)
    );

    CREATE TABLE IF NOT EXISTS ai_request_logs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      correlation_id TEXT NOT NULL,
      prompt_version TEXT NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      tokens_used INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      feedback TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_checkpoints (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      current_state TEXT NOT NULL,
      proposed_action TEXT,
      requires_approval INTEGER NOT NULL DEFAULT 0,
      approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      approval_status TEXT NOT NULL DEFAULT 'pending',
      state_history TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      request_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      key TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leads_tenant_status ON leads(tenant_id, status);
    CREATE INDEX IF NOT EXISTS idx_opp_tenant_stage ON opportunities(tenant_id, stage);
    CREATE INDEX IF NOT EXISTS idx_audit_tenant_created ON audit_logs(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activities_entity ON activities(tenant_id, entity_type, entity_id);
  `);
}

function seedDatabase(db: SqliteDb) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM tenants').get() as { cnt: number };
  if (existing && existing.cnt > 0) return;

  const now = new Date().toISOString();
  const tenantId = 'tenant-orion-001';
  const teamEnterprise = 'team-enterprise';
  const teamMidMarket = 'team-midmarket';
  const teamGrowth = 'team-growth';

  db.prepare(`INSERT INTO tenants (id, name, slug, plan, ai_enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)`)
    .run(tenantId, 'Orion Global Enterprises', 'orion-global', 'enterprise', now);

  const insertTeam = db.prepare(`INSERT INTO teams (id, tenant_id, name, region, created_at) VALUES (?, ?, ?, ?, ?)`);
  insertTeam.run(teamEnterprise, tenantId, 'Enterprise West', 'North America', now);
  insertTeam.run(teamMidMarket, tenantId, 'Mid-Market EMEA', 'Europe', now);
  insertTeam.run(teamGrowth, tenantId, 'Growth & Inbound', 'Global', now);

  const insertUser = db.prepare(`
    INSERT INTO users (id, tenant_id, team_id, email, password_hash, full_name, role, title, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const uAdmin = 'usr-admin-01';
  const uMgr = 'usr-mgr-01';
  const uRep1 = 'usr-rep-01';
  const uRep2 = 'usr-rep-02';
  const uMkt = 'usr-mkt-01';
  const uSup = 'usr-sup-01';

  insertUser.run(uAdmin, tenantId, teamEnterprise, 'admin@clientsphere.io', hashPassword('Admin@123!'), 'Aarav Sharma', 'admin', 'VP Platform & CRM Admin', now);
  insertUser.run(uMgr, tenantId, teamEnterprise, 'manager@clientsphere.io', hashPassword('Manager@123!'), 'Maya Patel', 'sales_manager', 'Regional Sales Director', now);
  insertUser.run(uRep1, tenantId, teamEnterprise, 'rep@clientsphere.io', hashPassword('Rep@123!'), 'Liam Carter', 'sales_rep', 'Senior Account Executive', now);
  insertUser.run(uRep2, tenantId, teamMidMarket, 'elena@clientsphere.io', hashPassword('Rep@123!'), 'Elena Brooks', 'sales_rep', 'Account Executive', now);
  insertUser.run(uMkt, tenantId, teamGrowth, 'marketing@clientsphere.io', hashPassword('Marketing@123!'), 'Sofia Nguyen', 'marketing', 'Demand Gen Lead', now);
  insertUser.run(uSup, tenantId, teamGrowth, 'support@clientsphere.io', hashPassword('Support@123!'), 'Noah Kim', 'support', 'Customer Success Specialist', now);

  const insertCo = db.prepare(`
    INSERT INTO companies (id, tenant_id, name, domain, industry, size_band, annual_revenue, health_score, owner_id, dedup_key, custom_fields, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  insertCo.run('co-1', tenantId, 'Vertex Cloud Systems', 'vertexcloud.io', 'Cloud Infrastructure', '1000-5000', 48000000, 94, uRep1, 'vertexcloud.io', JSON.stringify({ tier: 'Strategic', region: 'US-West' }), now, now);
  insertCo.run('co-2', tenantId, 'Meridian HealthTech', 'meridianhealth.com', 'Healthcare SaaS', '500-1000', 22000000, 88, uRep1, 'meridianhealth.com', JSON.stringify({ tier: 'Enterprise', region: 'US-East' }), now, now);
  insertCo.run('co-3', tenantId, 'Helios Energy Group', 'heliosenergy.eu', 'Renewable Energy', '1000-5000', 65000000, 76, uRep2, 'heliosenergy.eu', JSON.stringify({ tier: 'Strategic', region: 'EU-Central' }), now, now);
  insertCo.run('co-4', tenantId, 'Kestrel FinOps', 'kestrelfinops.com', 'Financial Technology', '200-500', 14500000, 91, uRep2, 'kestrelfinops.com', JSON.stringify({ tier: 'Mid-Market', region: 'UK' }), now, now);
  insertCo.run('co-5', tenantId, 'Aether Robotics', 'aetherrobotics.ai', 'Industrial AI', '200-500', 19000000, 82, uMgr, 'aetherrobotics.ai', JSON.stringify({ tier: 'Enterprise', region: 'APAC' }), now, now);

  const insertContact = db.prepare(`
    INSERT INTO contacts (id, tenant_id, first_name, last_name, email, phone, job_title, owner_id, team_id, email_consent, call_consent, dedup_key, custom_fields, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', 1, ?, ?)
  `);
  insertContact.run('ct-1', tenantId, 'Clara', 'Bennett', 'clara.bennett@vertexcloud.io', '+1-415-555-0101', 'Chief Revenue Officer', uRep1, teamEnterprise, 1, 1, 'clara.bennett@vertexcloud.io', now, now);
  insertContact.run('ct-2', tenantId, 'Marcus', 'Vance', 'marcus.vance@advisoryboard.io', '+1-415-555-0148', 'Fractional CTO & Board Advisor', uRep1, teamEnterprise, 1, 1, 'marcus.vance@advisoryboard.io', now, now);
  insertContact.run('ct-3', tenantId, 'Priya', 'Desai', 'priya.desai@meridianhealth.com', '+1-617-555-0182', 'VP Engineering', uRep1, teamEnterprise, 1, 0, 'priya.desai@meridianhealth.com', now, now);
  insertContact.run('ct-4', tenantId, 'Henrik', 'Lindqvist', 'henrik.l@heliosenergy.eu', '+46-8-555-0199', 'Head of Digital Ops', uRep2, teamMidMarket, 1, 1, 'henrik.l@heliosenergy.eu', now, now);
  insertContact.run('ct-5', tenantId, 'Amira', 'Hassan', 'amira.hassan@kestrelfinops.com', '+44-20-555-0124', 'CFO', uRep2, teamMidMarket, 1, 1, 'amira.hassan@kestrelfinops.com', now, now);

  // Many-to-many contact <-> company (Marcus Vance is linked to 3 companies!)
  const insertLink = db.prepare(`
    INSERT INTO contact_companies (id, tenant_id, contact_id, company_id, relationship_role, is_primary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertLink.run('cc-1', tenantId, 'ct-1', 'co-1', 'Executive Buyer', 1, now);
  insertLink.run('cc-2', tenantId, 'ct-2', 'co-1', 'Board Advisor', 0, now);
  insertLink.run('cc-3', tenantId, 'ct-2', 'co-2', 'Technical Advisor', 1, now);
  insertLink.run('cc-4', tenantId, 'ct-2', 'co-5', 'Investor / Chair', 0, now);
  insertLink.run('cc-5', tenantId, 'ct-3', 'co-2', 'Champion', 1, now);
  insertLink.run('cc-6', tenantId, 'ct-4', 'co-3', 'Decision Maker', 1, now);
  insertLink.run('cc-7', tenantId, 'ct-5', 'co-4', 'Economic Buyer', 1, now);

  const insertLead = db.prepare(`
    INSERT INTO leads (id, tenant_id, first_name, last_name, email, phone, company_name, source, status, score, score_factors, owner_id, team_id, dedup_key, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  insertLead.run('ld-1', tenantId, 'Jordan', 'Ellis', 'jordan.ellis@solarisgrid.io', '+1-512-555-0133', 'Solaris Grid', 'web_form', 'qualified', 89,
    JSON.stringify([{ factor: 'Corporate email domain', delta: 20 }, { factor: 'Enterprise intent form', delta: 35 }, { factor: 'High engagement (3 visits)', delta: 34 }]), uRep1, teamEnterprise, 'jordan.ellis@solarisgrid.io', now, now);
  insertLead.run('ld-2', tenantId, 'Rohan', 'Mehta', 'rohan@cobaltdata.in', '+91-80-5555-0172', 'Cobalt Data Labs', 'partner_referral', 'contacted', 82,
    JSON.stringify([{ factor: 'Partner referral bonus', delta: 30 }, { factor: 'Corporate email domain', delta: 20 }, { factor: 'Budget confirmed', delta: 32 }]), uRep1, teamEnterprise, 'rohan@cobaltdata.in', now, now);
  insertLead.run('ld-3', tenantId, 'Isabelle', 'Moreau', 'i.moreau@lumina-biotech.fr', '+33-1-555-0188', 'Lumina Biotech', 'webinar', 'new', 74,
    JSON.stringify([{ factor: 'Webinar attendance', delta: 24 }, { factor: 'VP/Director title match', delta: 25 }, { factor: 'Target industry fit', delta: 25 }]), uRep2, teamMidMarket, 'i.moreau@lumina-biotech.fr', now, now);
  insertLead.run('ld-4', tenantId, 'Daniel', 'Park', 'dpark@stratoslogistics.com', '+1-312-555-0160', 'Stratos Logistics', 'inbound_api', 'new', 61,
    JSON.stringify([{ factor: 'Corporate email domain', delta: 20 }, { factor: 'Pricing page visit', delta: 21 }, { factor: 'Mid-market segment', delta: 20 }]), uMkt, teamGrowth, 'dpark@stratoslogistics.com', now, now);
  insertLead.run('ld-5', tenantId, 'Chloe', 'Adams', 'chloe.adams@gmail.com', null, 'Freelance Studio', 'web_form', 'unqualified', 28,
    JSON.stringify([{ factor: 'Free email provider', delta: -12 }, { factor: 'No company domain', delta: 10 }, { factor: 'Low intent signal', delta: 30 }]), uMkt, teamGrowth, 'chloe.adams@gmail.com', now, now);

  const pipelineId = 'pipe-enterprise';
  const stages = [
    { key: 'qualification', label: 'Qualification', probability: 20, color: 'sky' },
    { key: 'discovery', label: 'Discovery', probability: 40, color: 'purple' },
    { key: 'proposal', label: 'Proposal Sent', probability: 65, color: 'purple' },
    { key: 'negotiation', label: 'Negotiation', probability: 85, color: 'sky' },
    { key: 'closed_won', label: 'Closed Won', probability: 100, color: 'green' },
    { key: 'closed_lost', label: 'Closed Lost', probability: 0, color: 'slate' },
  ];
  db.prepare(`INSERT INTO pipelines (id, tenant_id, name, stages, is_default, created_at) VALUES (?, ?, ?, ?, 1, ?)`)
    .run(pipelineId, tenantId, 'Enterprise SaaS Sales Pipeline', JSON.stringify(stages), now);

  const insertOpp = db.prepare(`
    INSERT INTO opportunities (id, tenant_id, pipeline_id, company_id, primary_contact_id, title, stage, amount, probability, expected_close_date, owner_id, team_id, status, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  insertOpp.run('opp-1', tenantId, pipelineId, 'co-1', 'ct-1', 'Vertex Cloud Global CRM Rollout', 'negotiation', 240000, 85, '2027-01-25', uRep1, teamEnterprise, 'open', now, now);
  insertOpp.run('opp-2', tenantId, pipelineId, 'co-2', 'ct-3', 'Meridian Compliance Pipeline Suite', 'proposal', 165000, 65, '2027-02-14', uRep1, teamEnterprise, 'open', now, now);
  insertOpp.run('opp-3', tenantId, pipelineId, 'co-3', 'ct-4', 'Helios EU Multi-Site Expansion', 'discovery', 320000, 40, '2027-03-10', uRep2, teamMidMarket, 'open', now, now);
  insertOpp.run('opp-4', tenantId, pipelineId, 'co-4', 'ct-5', 'Kestrel FinOps Automation Pack', 'closed_won', 98000, 100, '2026-12-18', uRep2, teamMidMarket, 'won', now, now);
  insertOpp.run('opp-5', tenantId, pipelineId, 'co-5', 'ct-2', 'Aether Robotics APAC Seat Expansion', 'qualification', 140000, 20, '2027-03-28', uMgr, teamEnterprise, 'open', now, now);

  // Multi-rep opportunity collaboration teams
  const insertOppTeam = db.prepare(`
    INSERT INTO opportunity_team_members (id, opportunity_id, user_id, member_role, split_percent, added_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertOppTeam.run('otm-1', 'opp-1', uRep1, 'owner', 70, now);
  insertOppTeam.run('otm-2', 'opp-1', uRep2, 'specialist', 20, now);
  insertOppTeam.run('otm-3', 'opp-1', uMgr, 'executive_sponsor', 10, now);
  insertOppTeam.run('otm-4', 'opp-2', uRep1, 'owner', 80, now);
  insertOppTeam.run('otm-5', 'opp-2', uMgr, 'collaborator', 20, now);
  insertOppTeam.run('otm-6', 'opp-3', uRep2, 'owner', 75, now);
  insertOppTeam.run('otm-7', 'opp-3', uRep1, 'collaborator', 25, now);

  const insertAct = db.prepare(`
    INSERT INTO activities (id, tenant_id, entity_type, entity_id, activity_type, subject, body, status, due_at, owner_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAct.run('act-1', tenantId, 'opportunity', 'opp-1', 'call', 'Executive pricing alignment call', 'Reviewed 3-year volume discount and SSO rollout timeline with Clara.', 'completed', '2026-12-21T15:00:00Z', uRep1, now);
  insertAct.run('act-2', tenantId, 'opportunity', 'opp-2', 'email', 'Security questionnaire & SOC2 package', 'Sent architecture diagram and pgvector tenant isolation spec.', 'completed', '2026-12-22T10:30:00Z', uRep1, now);
  insertAct.run('act-3', tenantId, 'lead', 'ld-1', 'followup', 'Schedule technical discovery demo', 'Follow up with Jordan Ellis on integration requirements.', 'pending', '2026-12-26T16:00:00Z', uRep1, now);
  insertAct.run('act-4', tenantId, 'company', 'co-3', 'task', 'Prepare EU data residency brief', 'Include Frankfurt PostgreSQL region and backup RPO/RTO details.', 'in_progress', '2026-12-28T12:00:00Z', uRep2, now);
  insertAct.run('act-5', tenantId, 'contact', 'ct-3', 'note', 'Support onboarding readiness check', 'Customer requested sandbox webhooks prior to Q1 launch.', 'completed', null, uSup, now);

  const insertRule = db.prepare(`
    INSERT INTO automation_rules (id, tenant_id, name, description, trigger_event, conditions, action_type, action_config, max_depth, is_active, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  insertRule.run('rule-1', tenantId, 'High-Score Lead Fast-Track', 'Auto-assign leads scoring >= 80 and schedule a 24h follow-up task.', 'lead.created',
    JSON.stringify({ minScore: 80 }), 'create_followup_task', JSON.stringify({ subject: 'High-priority lead follow-up (SLA 24h)', dueHours: 24 }), 3, uAdmin, now);
  insertRule.run('rule-2', tenantId, 'Negotiation Stage Executive Alert', 'Notify sales manager and log executive sponsor task when deal >= $150k enters negotiation.', 'opportunity.stage_changed',
    JSON.stringify({ stage: 'negotiation', minAmount: 150000 }), 'create_followup_task', JSON.stringify({ subject: 'Executive sponsor review required', dueHours: 12 }), 2, uAdmin, now);
  insertRule.run('rule-3', tenantId, 'Closed-Won Onboarding Handoff', 'Create Customer Success onboarding kickoff task when a deal is won.', 'opportunity.stage_changed',
    JSON.stringify({ stage: 'closed_won' }), 'assign_onboarding', JSON.stringify({ subject: 'Kickoff customer onboarding checklist', dueHours: 48 }), 2, uMgr, now);

  const insertExec = db.prepare(`
    INSERT INTO automation_executions (id, tenant_id, rule_id, entity_type, entity_id, idempotency_key, status, attempts, result_summary, executed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertExec.run('exec-1', tenantId, 'rule-1', 'lead', 'ld-1', 'rule-1:lead:ld-1:v1', 'succeeded', 1, 'Created follow-up task for Jordan Ellis (score 89)', now);
  insertExec.run('exec-2', tenantId, 'rule-2', 'opportunity', 'opp-1', 'rule-2:opp:opp-1:neg', 'succeeded', 1, 'Executive sponsor review task logged for Vertex Cloud', now);
  insertExec.run('exec-3', tenantId, 'rule-2', 'opportunity', 'opp-1', 'rule-2:opp:opp-1:neg-dup', 'skipped_loop_guard', 1, 'Loop guard blocked recursive re-trigger at depth 2', now);

  const insertInt = db.prepare(`
    INSERT INTO integrations (id, tenant_id, provider_key, name, category, status, config, last_event_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertInt.run('int-1', tenantId, 'sendgrid_sandbox', 'Email & Calendar Sandbox', 'email', 'connected', JSON.stringify({ sandboxMode: true, region: 'us-west', consentRequired: true }), now, now);
  insertInt.run('int-2', tenantId, 'cal_sync', 'Orion Calendar Bridge', 'calendar', 'connected', JSON.stringify({ twoWaySync: true, reminderMins: 15 }), now, now);
  insertInt.run('int-3', tenantId, 'twilio_mock', 'Telephony Webhook Mock', 'telephony', 'connected', JSON.stringify({ webhookSigned: true, recordConsentCheck: true }), now, now);
  insertInt.run('int-4', tenantId, 'web_lead_capture', 'External Lead-Capture Endpoint', 'lead_capture', 'connected', JSON.stringify({ endpoint: '/api/v1/integrations/webhooks/lead-capture', hmacVerified: true }), now, now);

  const insertDoc = db.prepare(`
    INSERT INTO ai_documents (id, tenant_id, source_type, source_id, title, content, access_scope, allowed_roles, embedding_version, is_revoked, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'mock-embed-v1', 0, ?)
  `);
  insertDoc.run('doc-1', tenantId, 'opportunity', 'opp-1', 'Vertex Cloud Global CRM Rollout Brief',
    'Vertex Cloud Systems ($240,000 ARR, Negotiation stage, 85% probability). Primary contact: Clara Bennett (CRO). Board advisor Marcus Vance is also advising Meridian HealthTech and Aether Robotics. Next milestone: 3-year pricing & SSO sign-off.',
    'sales_team', JSON.stringify(['admin', 'sales_manager', 'sales_rep']), now);
  insertDoc.run('doc-2', tenantId, 'company', 'co-2', 'Meridian HealthTech Security & Compliance Notes',
    'Meridian HealthTech requires SOC2 Type II evidence, tenant-isolated pgvector retrieval, role-based access enforcement, and zero retention of sensitive PII in LLM logs. Deal value: $165,000.',
    'org_wide', JSON.stringify(['admin', 'sales_manager', 'sales_rep', 'support']), now);
  insertDoc.run('doc-3', tenantId, 'policy', 'pol-discount', 'Admin Discount Approval Policy (Confidential)',
    'Discounts above 15% require VP Admin or Sales Manager approval logged via human-in-the-loop workflow checkpoint. Executive escalations are audited in audit_logs.',
    'management_only', JSON.stringify(['admin', 'sales_manager']), now);

  const insertCheckpoint = db.prepare(`
    INSERT INTO agent_checkpoints (id, tenant_id, user_id, idempotency_key, current_state, proposed_action, requires_approval, approval_status, state_history, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, 'pending', ?, ?, ?)
  `);
  insertCheckpoint.run(
    'chk-1', tenantId, uRep1, 'agent:opp-1:discount-proposal-v1', 'awaiting_approval',
    JSON.stringify({
      tool: 'update_opportunity_discount',
      opportunityId: 'opp-1',
      title: 'Vertex Cloud Global CRM Rollout',
      proposedDiscountPercent: 18,
      reason: '3-year enterprise commitment requested by CRO Clara Bennett',
      estimatedImpact: '-$43,200 ARR vs list price',
    }),
    JSON.stringify([
      { state: 'plan', note: 'Analyzed opportunity opp-1 and policy pol-discount', ts: now },
      { state: 'retrieve', note: 'Retrieved 2 authorized grounding documents', ts: now },
      { state: 'validate', note: '18% discount exceeds 15% autonomous threshold -> HITL required', ts: now },
      { state: 'awaiting_approval', note: 'Paused cleanly for Manager/Admin approval', ts: now },
    ]),
    now, now
  );

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (id, tenant_id, actor_id, actor_role, action, entity_type, entity_id, request_id, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run('aud-1', tenantId, uAdmin, 'admin', 'system.seeded', 'tenant', tenantId, 'req-seed-001', JSON.stringify({ note: 'Initial enterprise dataset provisioned' }), now);
  insertAudit.run('aud-2', tenantId, uMgr, 'sales_manager', 'opportunity.team_updated', 'opportunity', 'opp-1', 'req-seed-002', JSON.stringify({ collaborators: 3 }), now);
  insertAudit.run('aud-3', tenantId, uAdmin, 'admin', 'automation.rule_enabled', 'automation_rule', 'rule-2', 'req-seed-003', JSON.stringify({ maxDepth: 2 }), now);

  const insertFlag = db.prepare(`INSERT INTO feature_flags (key, description, enabled, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)`);
  insertFlag.run('ai_copilot_enabled', 'Enable AI Copilot & grounded Q&A assistant across authorized roles', 1, uAdmin, now);
  insertFlag.run('agentic_hitl_workflows', 'Enable bounded multi-step agent workflows with human approval gates', 1, uAdmin, now);
  insertFlag.run('auto_lead_scoring', 'Automatically invoke FastAPI explainable lead scoring on new leads', 1, uAdmin, now);
  insertFlag.run('webhook_signature_strict', 'Enforce HMAC-SHA256 verification on external lead-capture webhooks', 1, uAdmin, now);
  insertFlag.run('maintenance_read_only', 'Emergency read-only kill switch for incident containment', 0, uAdmin, now);
}

export function writeAuditLog(
  db: SqliteDb,
  params: {
    tenantId: string;
    actorId: string | null;
    actorRole: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    requestId?: string;
    metadata?: Record<string, unknown>;
  }
) {
  db.prepare(`
    INSERT INTO audit_logs (id, tenant_id, actor_id, actor_role, action, entity_type, entity_id, request_id, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.tenantId,
    params.actorId,
    params.actorRole,
    params.action,
    params.entityType,
    params.entityId || null,
    params.requestId || 'internal',
    JSON.stringify(params.metadata || {}),
    new Date().toISOString()
  );
}
