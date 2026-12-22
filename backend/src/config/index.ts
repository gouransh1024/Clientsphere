import dotenv from 'dotenv';
dotenv.config();

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.API_PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  dbClient: process.env.DB_CLIENT || 'sqlite',
  sqlitePath: process.env.SQLITE_PATH || './data/clientsphere.db',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'clientsphere-dev-access-secret-do-not-use-in-prod-32ch',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'clientsphere-dev-refresh-secret-do-not-use-in-prod-32ch',
  accessTokenTtlSec: 60 * 60 * 2, // 2h for smooth demo experience
  refreshTokenTtlSec: 60 * 60 * 24 * 7,
  intelligenceUrl: process.env.INTELLIGENCE_SERVICE_URL || 'http://127.0.0.1:8000',
  intelligenceToken: process.env.INTELLIGENCE_INTERNAL_TOKEN || 'dev-internal-token',
  webhookSecret: process.env.WEBHOOK_SIGNING_SECRET || 'clientsphere-webhook-dev-secret',
  aiEnabled: process.env.AI_ENABLED !== 'false',
};

export type UserRole = 'admin' | 'sales_manager' | 'sales_rep' | 'marketing' | 'support';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'CRM Administrator',
  sales_manager: 'Sales Manager',
  sales_rep: 'Sales Representative',
  marketing: 'Marketing User',
  support: 'Support User',
};

/**
 * Single source of truth for module permissions.
 * Enforced on the server via requireRoles() AND mirrored in the frontend Sidebar.
 */
export const MODULE_PERMISSIONS = {
  dashboard: ['admin', 'sales_manager', 'sales_rep', 'marketing', 'support'] as UserRole[],
  leads: ['admin', 'sales_manager', 'sales_rep', 'marketing'] as UserRole[],
  leadsWrite: ['admin', 'sales_manager', 'sales_rep', 'marketing'] as UserRole[],
  leadsDelete: ['admin', 'sales_manager'] as UserRole[],
  contacts: ['admin', 'sales_manager', 'sales_rep', 'marketing', 'support'] as UserRole[],
  contactsWrite: ['admin', 'sales_manager', 'sales_rep', 'marketing'] as UserRole[],
  companies: ['admin', 'sales_manager', 'sales_rep', 'marketing', 'support'] as UserRole[],
  companiesWrite: ['admin', 'sales_manager', 'sales_rep'] as UserRole[],
  opportunities: ['admin', 'sales_manager', 'sales_rep'] as UserRole[],
  opportunitiesWrite: ['admin', 'sales_manager', 'sales_rep'] as UserRole[],
  activities: ['admin', 'sales_manager', 'sales_rep', 'marketing', 'support'] as UserRole[],
  imports: ['admin', 'sales_manager', 'marketing'] as UserRole[],
  automation: ['admin', 'sales_manager'] as UserRole[],
  automationWrite: ['admin'] as UserRole[],
  forecasting: ['admin', 'sales_manager'] as UserRole[],
  integrations: ['admin', 'marketing'] as UserRole[],
  integrationsWrite: ['admin'] as UserRole[],
  aiAssistant: ['admin', 'sales_manager', 'sales_rep', 'marketing', 'support'] as UserRole[],
  aiApprovals: ['admin', 'sales_manager'] as UserRole[],
  adminPanel: ['admin'] as UserRole[],
  auditLogs: ['admin'] as UserRole[],
  incidentRca: ['admin'] as UserRole[],
  featureFlags: ['admin'] as UserRole[],
};
