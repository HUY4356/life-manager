/**
 * Trang Swagger UI tối giản, nạp thư viện từ CDN.
 * Không dùng @fastify/swagger để tránh thêm dependency và lệch package-lock.
 */
export const swaggerHtml = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Life Manager API — Tài liệu</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; }
    .swagger-ui .topbar { display: none; }
    .lm-header {
      padding: 12px 20px;
      font-family: system-ui, -apple-system, Segoe UI, sans-serif;
      background: #111827;
      color: #fff;
      font-size: 14px;
    }
    .lm-header a { color: #93c5fd; }
  </style>
</head>
<body>
  <div class="lm-header">
    <strong>Life Manager API</strong> — tài liệu OpenAPI ·
    <a href="/openapi.json">openapi.json</a> ·
    <a href="/health/ready">health</a>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: '/openapi.json',
      dom_id: '#swagger-ui',
      deepLinking: true,
      persistAuthorization: true,
      displayRequestDuration: true,
      tryItOutEnabled: true,
      filter: true,
    });
  </script>
</body>
</html>`;
