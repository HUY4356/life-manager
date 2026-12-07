import { config } from '../config.js';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

/**
 * Gửi email đặt lại mật khẩu qua Resend REST API.
 * Không throw: lỗi gửi mail không được làm hỏng response (tránh dò tài khoản).
 * Trả { sent, reason? } để service có thể log nếu cần.
 */
export async function sendPasswordResetEmail({ to, resetUrl, expiresAt }) {
  if (!config.resendApiKey) {
    console.warn(
      '[email] RESEND_API_KEY chưa cấu hình; email đặt lại mật khẩu không được gửi.',
    );
    return { sent: false, reason: 'EMAIL_NOT_CONFIGURED' };
  }

  const expiresText =
    expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt);
  const safeUrl = escapeHtml(resetUrl);

  const subject = 'Đặt lại mật khẩu Life Manager';
  const text = [
    'Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản Life Manager.',
    '',
    `Mở liên kết sau để đặt mật khẩu mới: ${resetUrl}`,
    '',
    `Liên kết hết hạn lúc: ${expiresText}`,
    '',
    'Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.',
  ].join('\n');

  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.5;color:#111827">
      <h2 style="margin:0 0 12px">Đặt lại mật khẩu Life Manager</h2>
      <p>Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản Life Manager.</p>
      <p>
        <a href="${safeUrl}"
           style="display:inline-block;padding:10px 18px;background:#111827;color:#fff;border-radius:6px;text-decoration:none">
          Đặt mật khẩu mới
        </a>
      </p>
      <p style="font-size:13px;color:#6b7280">Hoặc mở liên kết: ${safeUrl}</p>
      <p style="font-size:13px;color:#6b7280">Liên kết hết hạn lúc: ${expiresText}</p>
      <p style="font-size:13px;color:#6b7280">
        Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.
      </p>
    </div>
  `.trim();

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.emailFrom,
        to: [to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('[email] Resend trả lỗi', res.status, detail.slice(0, 500));
      return { sent: false, reason: 'EMAIL_PROVIDER_ERROR' };
    }

    return { sent: true };
  } catch (err) {
    console.error(
      '[email] Không gửi được email đặt lại mật khẩu:',
      err?.message ?? err,
    );
    return { sent: false, reason: 'EMAIL_SEND_FAILED' };
  }
}
