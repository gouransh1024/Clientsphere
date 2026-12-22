export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'ClientSphere Enterprise CRM API',
    version: '1.0.0',
    description:
      'Modular Node.js/Express REST API for ClientSphere CRM with JWT RBAC, M2M contact-company relationships, opportunity teams, optimistic concurrency, workflow automation, HMAC webhooks, and AI orchestration.',
  },
  servers: [{ url: 'http://localhost:4000', description: 'Local Development API' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/health': { get: { summary: 'Liveness probe', responses: { '200': { description: 'Healthy' } } } },
    '/ready': { get: { summary: 'Readiness probe (DB check)', responses: { '200': { description: 'Ready' } } } },
    '/api/v1/auth/login': { post: { summary: 'Authenticate user and issue JWT + refresh token', responses: { '200': { description: 'Authenticated' }, '401': { description: 'Invalid credentials' } } } },
    '/api/v1/auth/refresh': { post: { summary: 'Refresh access token using revocable refresh token', responses: { '200': { description: 'New access token' } } } },
    '/api/v1/auth/logout': { post: { summary: 'Revoke refresh token', responses: { '200': { description: 'Logged out' } } } },
    '/api/v1/dashboard': { get: { summary: 'Role-scoped dashboard KPIs', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } } },
    '/api/v1/leads': {
      get: { summary: 'List leads (role-scoped)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create lead with dedup & explainable scoring', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' }, '409': { description: 'Duplicate lead' } } },
    },
    '/api/v1/leads/{id}': {
      patch: { summary: 'Update lead with optimistic locking (version required)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated' }, '409': { description: 'Version conflict' } } },
      delete: { summary: 'Delete lead (Admin / Sales Manager only)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Deleted' }, '403': { description: 'Forbidden' } } },
    },
    '/api/v1/contacts': {
      get: { summary: 'List contacts with M2M company associations', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create contact', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/api/v1/contacts/{id}/companies': {
      post: { summary: 'Associate existing contact with additional company (M2M)', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Linked' } } },
    },
    '/api/v1/companies': {
      get: { summary: 'List companies with contact and deal counts', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create company', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/api/v1/opportunities': {
      get: { summary: 'List opportunities with team collaboration members', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create opportunity', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/api/v1/opportunities/{id}/stage': {
      patch: { summary: 'Move pipeline stage & trigger automations', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated' }, '409': { description: 'Version conflict' } } },
    },
    '/api/v1/opportunities/{id}/team': {
      post: { summary: 'Add collaborator to opportunity team', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Added' } } },
    },
    '/api/v1/automation/rules': {
      get: { summary: 'List automation rules & executions (Admin/Manager)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
      post: { summary: 'Create automation rule (Admin only)', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/api/v1/imports/process': {
      post: { summary: 'Process CSV via FastAPI normalization, dedup & scoring', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Processed' } } },
    },
    '/api/v1/integrations/webhooks/lead-capture': {
      post: { summary: 'External lead capture webhook (HMAC-SHA256 verified)', responses: { '201': { description: 'Accepted' }, '401': { description: 'Invalid signature' } } },
    },
    '/api/v1/ai/query': {
      post: { summary: 'Role-aware grounded AI Q&A with graceful fallback', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Answered' } } },
    },
    '/api/v1/ai/checkpoints/{id}/decision': {
      post: { summary: 'Approve or reject HITL agent checkpoint (Admin/Manager)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Recorded' }, '403': { description: 'Forbidden' } } },
    },
    '/api/v1/forecasting': {
      get: { summary: 'Sales velocity & weighted forecast via FastAPI', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
    '/api/v1/admin/users': {
      get: { summary: 'User & RBAC management (Admin only)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
    '/api/v1/admin/audit-logs': {
      get: { summary: 'Immutable audit trail (Admin only)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
    '/api/v1/admin/feature-flags': {
      get: { summary: 'Operational kill-switches & feature flags (Admin only)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } } },
    },
  },
};
