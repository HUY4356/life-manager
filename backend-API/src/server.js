import { config } from './config.js';
import { prisma } from './db.js';
import { buildApp } from './app.js';
import { startScheduler } from './modules/he-thong/scheduler.js';

const app = await buildApp();

// Ghi lại lỗi bất đồng bộ không được await thay vì để Node thoát im lặng.
// Lỗi log cũng được bọc để không tạo thêm unhandled rejection.
process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  try {
    app.log.error({ err }, 'Unhandled promise rejection');
  } catch {
    console.error('Unhandled promise rejection', err);
  }
});

const stopScheduler = startScheduler(app.log);

let shuttingDown = false;

async function shutdown(signal) {
  // SIGINT và SIGTERM có thể cùng tới; chỉ tắt một lần.
  if (shuttingDown) return;
  shuttingDown = true;

  app.log.info(`Nhận ${signal}, đang tắt server...`);
  stopScheduler();
  try {
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  } catch (err) {
    app.log.error(err, 'Lỗi khi tắt server');
    process.exit(1);
  }
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}