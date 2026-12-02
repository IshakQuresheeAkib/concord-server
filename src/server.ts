import 'dotenv/config';
import { closeDatabase } from './db/client.js';
import { createInitializedRuntime } from './runtime.js';

async function start(): Promise<void> {
  const { app, env, logger } = await createInitializedRuntime();

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'concord-server listening');
  });

  let shuttingDown = false;

  const shutdown = (signal: string): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'shutting down concord-server');

    server.close((closeErr) => {
      if (closeErr) {
        logger.error({ err: closeErr }, 'error closing HTTP server');
      }
      void closeDatabase()
        .then(() => {
          process.exit(closeErr ? 1 : 0);
        })
        .catch((dbErr: unknown) => {
          logger.error({ err: dbErr }, 'error closing MongoDB client');
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

start().catch((err: unknown) => {
  console.error('Failed to start concord-server:', err);
  process.exit(1);
});
