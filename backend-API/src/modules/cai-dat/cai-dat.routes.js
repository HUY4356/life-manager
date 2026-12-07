import * as service from './cai-dat.service.js';
import { updateSettingsSchema } from './cai-dat.schema.js';

export default async function settingsRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  /** GET /settings — cài đặt hiện tại (tự tạo mặc định nếu chưa có). */
  app.get('/', async (request) => service.getOrCreate(request.user.sub));

  /** PATCH /settings — cập nhật một phần cài đặt. */
  app.patch('/', async (request) => {
    const input = updateSettingsSchema.parse(request.body ?? {});
    return service.update(request.user.sub, input);
  });
}
