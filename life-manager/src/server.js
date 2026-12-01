import { config } from './config.js';
import { prisma } from './db.js';
import { buildApp } from './app.js';

const app = await buildApp();

async function shutdown(signal) {
  app.log.info(`Nhận ${signal}, đang tắt server...`);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
