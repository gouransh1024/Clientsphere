import { createApp } from './app';
import { config } from './config';
import { getDb } from './db/database';
import { logStructured } from './config/security';

// Initialize DB & seed before listening
getDb();

const app = createApp();
const server = app.listen(config.port, () => {
  logStructured('info', 'server_started', {
    port: config.port,
    dbClient: config.dbClient,
    env: config.env,
    intelligenceUrl: config.intelligenceUrl,
  });
});

function shutdown(signal: string) {
  logStructured('info', 'graceful_shutdown_started', { signal });
  server.close(() => {
    logStructured('info', 'server_closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
