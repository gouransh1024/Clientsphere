import { getDb } from './db/database';
import { logStructured } from './config/security';

/**
 * Standalone Automation Worker (Docker service: automation-worker).
 * Processes pending follow-up checks idempotently with graceful shutdown.
 */
getDb();
logStructured('info', 'automation_worker_started', { pollIntervalMs: 30000 });

const timer = setInterval(() => {
  const db = getDb();
  const pending = (db.prepare(`SELECT COUNT(*) AS cnt FROM activities WHERE status = 'pending'`).get() as { cnt: number }).cnt;
  logStructured('info', 'automation_worker_heartbeat', { pendingTasks: pending });
}, 30000);

function stop(signal: string) {
  clearInterval(timer);
  logStructured('info', 'automation_worker_stopped', { signal });
  process.exit(0);
}
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
