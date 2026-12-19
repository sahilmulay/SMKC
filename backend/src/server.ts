import { app } from './app';
import { config } from './config';
import { db } from './database/db';

const host = config.host;

const server = app.listen(config.port, host, () => {
  console.log(`=======================================================`);
  console.log(` SMKC GeoPresence Backend Service Started`);
  console.log(` Environment : ${config.env}`);
  console.log(` Host        : ${host}`);
  console.log(` Port        : ${config.port}`);
  console.log(` Database    : ${config.db.driver}`);
  console.log(` API Prefix  : ${config.apiPrefix}`);
  console.log(`=======================================================`);
});

const gracefulShutdown = async (signal: string) => {
  console.log(`[Server] Received ${signal}. Initiating graceful shutdown...`);
  server.close(async () => {
    try {
      if ('close' in db && typeof (db as any).close === 'function') {
        await (db as any).close();
      }
      console.log('[Server] Database pool closed. Server terminated cleanly.');
      process.exit(0);
    } catch (err) {
      console.error('[Server Error during shutdown]', err);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error('[Server] Forceful shutdown initiated after timeout.');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
