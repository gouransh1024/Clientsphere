import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { getDb } from './db/database';
import { errorHandler, requestIdMiddleware, sendError } from './middleware';
import authRoutes from './routes/auth';
import crmRoutes from './routes/crm';
import pipelineRoutes from './routes/pipelines';
import automationRoutes from './routes/automation';
import integrationsRoutes from './routes/integrations';
import aiRoutes from './routes/ai';
import adminRoutes from './routes/admin';
import { openApiSpec } from './docs/openapi';

export function createApp() {
  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : [config.corsOrigin, 'http://localhost:3000', 'http://127.0.0.1:3000'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(requestIdMiddleware);

  // Health, readiness, metrics
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'clientsphere-api', ts: new Date().toISOString() });
  });

  app.get('/ready', (_req, res) => {
    try {
      const db = getDb();
      db.prepare('SELECT 1 AS ok').get();
      res.json({ status: 'ready', db: config.dbClient, intelligenceUrl: config.intelligenceUrl });
    } catch {
      res.status(503).json({ status: 'not_ready' });
    }
  });

  app.get('/metrics', (_req, res) => {
    const db = getDb();
    const leads = (db.prepare('SELECT COUNT(*) AS c FROM leads').get() as { c: number }).c;
    const opps = (db.prepare('SELECT COUNT(*) AS c FROM opportunities').get() as { c: number }).c;
    const aiLogs = (db.prepare('SELECT COUNT(*) AS c FROM ai_request_logs').get() as { c: number }).c;
    res.type('text/plain').send(
      [
        '# HELP clientsphere_leads_total Total leads stored',
        '# TYPE clientsphere_leads_total gauge',
        `clientsphere_leads_total ${leads}`,
        '# HELP clientsphere_opportunities_total Total opportunities stored',
        '# TYPE clientsphere_opportunities_total gauge',
        `clientsphere_opportunities_total ${opps}`,
        '# HELP clientsphere_ai_requests_total Total AI requests logged',
        '# TYPE clientsphere_ai_requests_total counter',
        `clientsphere_ai_requests_total ${aiLogs}`,
      ].join('\n')
    );
  });

  // OpenAPI Spec
  app.get('/api/v1/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  // Versioned REST API routes (mount public webhook router before auth-protected routers)
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', integrationsRoutes);
  app.use('/api/v1', crmRoutes);
  app.use('/api/v1', pipelineRoutes);
  app.use('/api/v1', automationRoutes);
  app.use('/api/v1', aiRoutes);
  app.use('/api/v1', adminRoutes);

  app.use((req, res) => {
    sendError(req, res, 404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} does not exist.`);
  });
  app.use(errorHandler);
  return app;
}
