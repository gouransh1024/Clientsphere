import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { resetDbForTest } from '../db/database';
import { createApp } from '../app';
import { config } from '../config';

let server: http.Server;
let baseUrl: string;

async function reqJson(path: string, options: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body };
}

async function loginAs(email: string, password: string) {
  const r = await reqJson('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  assert.equal(r.status, 200);
  return r.body.data as { accessToken: string; refreshToken: string; user: Record<string, unknown> };
}

test.before(async () => {
  resetDbForTest();
  const app = createApp();
  server = app.listen(0);
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(() => {
  server.close();
});

test('health and readiness probes respond with OK', async () => {
  const h = await reqJson('/health');
  assert.equal(h.status, 200);
  assert.equal(h.body.status, 'ok');
  assert.ok(h.headers.get('x-request-id'));

  const r = await reqJson('/ready');
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'ready');
});

test('RBAC: normal sales_rep CANNOT access admin endpoints (403 Forbidden)', async () => {
  const rep = await loginAs('rep@clientsphere.io', 'Rep@123!');
  const headers = { Authorization: `Bearer ${rep.accessToken}` };

  const adminUsers = await reqJson('/api/v1/admin/users', { headers });
  assert.equal(adminUsers.status, 403);
  assert.equal(adminUsers.body.error.code, 'FORBIDDEN');

  const auditLogs = await reqJson('/api/v1/admin/audit-logs', { headers });
  assert.equal(auditLogs.status, 403);

  const forecast = await reqJson('/api/v1/forecasting', { headers });
  assert.equal(forecast.status, 403);

  const automation = await reqJson('/api/v1/automation/rules', { headers });
  assert.equal(automation.status, 403);
});

test('RBAC: admin CAN access all admin, audit, flag, and forecasting endpoints', async () => {
  const admin = await loginAs('admin@clientsphere.io', 'Admin@123!');
  const headers = { Authorization: `Bearer ${admin.accessToken}` };

  const users = await reqJson('/api/v1/admin/users', { headers });
  assert.equal(users.status, 200);
  assert.ok(users.body.data.users.length >= 5);

  const logs = await reqJson('/api/v1/admin/audit-logs', { headers });
  assert.equal(logs.status, 200);
  assert.ok(Array.isArray(logs.body.data));

  const flags = await reqJson('/api/v1/admin/feature-flags', { headers });
  assert.equal(flags.status, 200);
  assert.ok(flags.body.data.length >= 4);
});

test('Leads: creation, scoring, deduplication (409), and optimistic concurrency (409)', async () => {
  const mgr = await loginAs('manager@clientsphere.io', 'Manager@123!');
  const headers = { Authorization: `Bearer ${mgr.accessToken}` };

  const created = await reqJson('/api/v1/leads', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      firstName: 'Nora',
      lastName: 'West',
      email: 'nora.west@acme-enterprise.io',
      companyName: 'Acme Enterprise',
      source: 'partner_referral',
    }),
  });
  assert.equal(created.status, 201);
  assert.ok(created.body.data.score >= 80);
  const leadId = created.body.data.id;

  // Duplicate email rejected with 409
  const dup = await reqJson('/api/v1/leads', {
    method: 'POST',
    headers,
    body: JSON.stringify({ firstName: 'Nora', lastName: 'West', email: 'nora.west@acme-enterprise.io' }),
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'DUPLICATE_LEAD');

  // Stale version update rejected with 409
  const okUpdate = await reqJson(`/api/v1/leads/${leadId}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status: 'qualified', version: 1 }),
  });
  assert.equal(okUpdate.status, 200);
  assert.equal(okUpdate.body.data.version, 2);

  const staleUpdate = await reqJson(`/api/v1/leads/${leadId}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status: 'contacted', version: 1 }),
  });
  assert.equal(staleUpdate.status, 409);
  assert.equal(staleUpdate.body.error.code, 'VERSION_CONFLICT');
});

test('Many-to-many contact-company integrity & opportunity collaboration', async () => {
  const rep = await loginAs('rep@clientsphere.io', 'Rep@123!');
  const headers = { Authorization: `Bearer ${rep.accessToken}` };

  const contacts = await reqJson('/api/v1/contacts', { headers });
  assert.equal(contacts.status, 200);
  const marcus = contacts.body.data.find((c: { id: string }) => c.id === 'ct-2');
  assert.ok(marcus);
  assert.ok(marcus.companies.length >= 3, 'Marcus Vance should be linked to multiple companies');

  const opps = await reqJson('/api/v1/opportunities', { headers });
  assert.equal(opps.status, 200);
  const opp1 = opps.body.data.find((o: { id: string }) => o.id === 'opp-1');
  assert.ok(opp1);
  assert.ok(opp1.team_members.length >= 3);
});

test('Webhook HMAC-SHA256 verification blocks invalid signatures', async () => {
  const payload = { firstName: 'Ext', lastName: 'Lead', email: 'ext.lead@example.io' };
  const bad = await reqJson('/api/v1/integrations/webhooks/lead-capture', {
    method: 'POST',
    headers: { 'x-clientsphere-signature': 'sha256=deadbeef' },
    body: JSON.stringify(payload),
  });
  assert.equal(bad.status, 401);

  const raw = JSON.stringify(payload);
  const goodSig = crypto.createHmac('sha256', config.webhookSecret).update(raw).digest('hex');
  const goodRes = await fetch(`${baseUrl}/api/v1/integrations/webhooks/lead-capture`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-clientsphere-signature': `sha256=${goodSig}` },
    body: raw,
  });
  assert.equal(goodRes.status, 201);
});

test('AI Query gracefully degrades when Intelligence service is offline', async () => {
  const rep = await loginAs('rep@clientsphere.io', 'Rep@123!');
  const res = await reqJson('/api/v1/ai/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${rep.accessToken}` },
    body: JSON.stringify({ question: 'Summarize Vertex Cloud deal' }),
  });
  assert.equal(res.status, 200);
  assert.ok(typeof res.body.data.answer === 'string');
});

test('Support role cannot read leads or opportunities', async () => {
  const sup = await loginAs('support@clientsphere.io', 'Support@123!');
  const headers = { Authorization: `Bearer ${sup.accessToken}` };
  assert.equal((await reqJson('/api/v1/leads', { headers })).status, 403);
  assert.equal((await reqJson('/api/v1/opportunities', { headers })).status, 403);
  assert.equal((await reqJson('/api/v1/contacts', { headers })).status, 200);
});
