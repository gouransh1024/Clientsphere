import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb, writeAuditLog } from '../db/database';
import { hashPassword, verifyPassword, signJwt, verifyJwt, sha256 } from '../config/security';
import { MODULE_PERMISSIONS, ROLE_LABELS, UserRole } from '../config';
import { AuthenticatedRequest, requireAuth, sendError, sendOk } from '../middleware';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

function getAllowedModulesForRole(role: UserRole): string[] {
  return Object.entries(MODULE_PERMISSIONS)
    .filter(([, roles]) => roles.includes(role))
    .map(([mod]) => mod);
}

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Invalid email or password format', parsed.error.flatten());
    return;
  }
  const db = getDb();
  const email = parsed.data.email.trim().toLowerCase();
  const user = db.prepare(`SELECT * FROM users WHERE LOWER(email) = ?`).get(email) as Record<string, unknown> | undefined;

  if (!user || !verifyPassword(parsed.data.password, String(user.password_hash))) {
    sendError(req, res, 401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
    return;
  }
  if (!user.is_active) {
    sendError(req, res, 403, 'ACCOUNT_DISABLED', 'This user account has been deactivated by an administrator.');
    return;
  }

  const role = String(user.role) as UserRole;
  const basePayload = {
    sub: String(user.id),
    email: String(user.email),
    role,
    name: String(user.full_name),
    tenantId: String(user.tenant_id),
    teamId: user.team_id ? String(user.team_id) : null,
  };
  const access = signJwt({ ...basePayload, type: 'access' }, 'access');
  const refresh = signJwt({ ...basePayload, type: 'refresh' }, 'refresh');

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO refresh_tokens (id, user_id, token_hash, revoked, expires_at, created_at)
    VALUES (?, ?, ?, 0, ?, ?)
  `).run(crypto.randomUUID(), String(user.id), sha256(refresh.token), new Date(refresh.exp * 1000).toISOString(), now);

  db.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).run(now, String(user.id));

  writeAuditLog(db, {
    tenantId: String(user.tenant_id),
    actorId: String(user.id),
    actorRole: role,
    action: 'auth.login',
    entityType: 'user',
    entityId: String(user.id),
    requestId: (req as AuthenticatedRequest).requestId,
  });

  sendOk(req, res, {
    accessToken: access.token,
    refreshToken: refresh.token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role,
      roleLabel: ROLE_LABELS[role],
      title: user.title,
      tenantId: user.tenant_id,
      teamId: user.team_id,
      allowedModules: getAllowedModulesForRole(role),
    },
  });
});

router.post('/refresh', (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(req, res, 400, 'VALIDATION_ERROR', 'Refresh token is required');
    return;
  }
  const payload = verifyJwt(parsed.data.refreshToken, 'refresh');
  if (!payload) {
    sendError(req, res, 401, 'REFRESH_INVALID', 'Refresh token is invalid or expired');
    return;
  }
  const db = getDb();
  const tokenHash = sha256(parsed.data.refreshToken);
  const stored = db.prepare(`SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked = 0`).get(tokenHash);
  if (!stored) {
    sendError(req, res, 401, 'REFRESH_REVOKED', 'Refresh token has been revoked');
    return;
  }
  const access = signJwt(
    {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      name: payload.name,
      tenantId: payload.tenantId,
      teamId: payload.teamId,
      type: 'access',
    },
    'access'
  );
  sendOk(req, res, { accessToken: access.token });
});

router.post('/logout', (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (parsed.success) {
    const db = getDb();
    db.prepare(`UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?`).run(sha256(parsed.data.refreshToken));
  }
  sendOk(req, res, { loggedOut: true });
});

router.get('/me', requireAuth, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const db = getDb();
  const user = db.prepare(`SELECT id, email, full_name, role, title, tenant_id, team_id, is_active FROM users WHERE id = ?`).get(authReq.user!.sub) as Record<string, unknown> | undefined;
  if (!user) {
    sendError(req, res, 404, 'USER_NOT_FOUND', 'User not found');
    return;
  }
  const role = String(user.role) as UserRole;
  sendOk(req, res, {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role,
    roleLabel: ROLE_LABELS[role],
    title: user.title,
    tenantId: user.tenant_id,
    teamId: user.team_id,
    allowedModules: getAllowedModulesForRole(role),
  });
});

// Helper used by seed/admin
export { hashPassword };
export default router;
