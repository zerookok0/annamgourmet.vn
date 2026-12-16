/**
 * vite.config.mjs — 构建配置（Cloudflare Pages: npm run build → dist）
 * 插件：previewShim（本地模拟 Functions + CSP）、checkoutInject（结账模板注入）、pixelInject（像素 ID 注入）、distReport（产物统计）
 */
import { defineConfig } from 'vite';
import { readdirSync, existsSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Cloudflare Pages
 *   Build command : npm run build
 *   Output        : dist
 *   NODE_VERSION  : 22
 *
 * 单入口 SPA；public/ 下的 /bp、/static、/media、/data、_headers、_redirects 原样托管。
 */

/* 本地 preview 用：读 _headers 拿 CSP + 把 Pages Functions 挂进来 */
function previewShim() {
  return {
    name: 'agm-preview-shim',
    configurePreviewServer(server) {
      const file = join(process.cwd(), 'public', '_headers');
      const headers = [];
      if (existsSync(file)) {
        for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
          const m = line.match(/^\s{2,}([A-Za-z0-9-]+):\s*(.+)$/);
          if (m) headers.push([m[1], m[2].trim()]);
        }
      }
      server.httpServer?.prependListener('request', (req, res) => {
        for (const [k, v] of headers) res.setHeader(k, v);
      });

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next();
        try {
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const body = chunks.length ? Buffer.concat(chunks) : undefined;
          const request = new Request('http://localhost' + req.url, {
            method: req.method,
            headers: req.headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          });
          const mod = req.url.startsWith('/api/cart')
            ? await import('./functions/api/cart.js')
            : await import('./functions/api/checkout.js');
          const ctx = { request, env: {}, params: {} };
          const resp = mod.onRequest ? await mod.onRequest(ctx) : await mod.onRequestGet(ctx);
          res.statusCode = resp.status;
          resp.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await resp.arrayBuffer()));
        } catch (e) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error_code: 'local_shim', message: String(e && e.message) }));
        }
      });
    },
  };
}

/* 把结账页模板 + 解析期内联脚本注入 index.html（connector 在 defer 阶段就要能找到表单） */
function checkoutInject() {
  return {
    name: 'agm-checkout-inject',
    transformIndexHtml(html) {
      const file = join(process.cwd(), 'src', 'shell', 'checkout-template.html');
      if (!existsSync(file)) return html;
      return html.replace('</body>', readFileSync(file, 'utf8') + '\n</body>');
    },
  };
}

/* 把 pixel.config.js 里的像素 ID 注入 index.html（唯一需要改的文件就是它） */
function pixelInject() {
  return {
    name: 'agm-pixel-inject',
    async transformIndexHtml(html) {
      let id = '__FB_PIXEL_ID__';
      try {
        const cfg = await import('./pixel.config.js');
        if (cfg && typeof cfg.FB_PIXEL_ID === 'string' && cfg.FB_PIXEL_ID.trim()) id = cfg.FB_PIXEL_ID.trim();
      } catch (e) {
        console.warn('[agm] 读取 pixel.config.js 失败，像素保持未配置：', e.message);
      }
      if (id === '__FB_PIXEL_ID__') return html;
      return html.replace('var FB_PIXEL_ID = "__FB_PIXEL_ID__";', `var FB_PIXEL_ID = ${JSON.stringify(id)};`);
    },
  };
}

/* 构建后统计 dist 文件数与体积（Cloudflare Pages 免费额度 20000 文件） */
function distReport() {
  return {
    name: 'agm-dist-report',
    closeBundle() {
      const dist = join(process.cwd(), 'dist');
      if (!existsSync(dist)) return;
      const walk = (d) => {
        let n = 0, bytes = 0;
        for (const f of readdirSync(d, { withFileTypes: true })) {
          const p = join(d, f.name);
          if (f.isDirectory()) {
            const r = walk(p);
            n += r.n;
            bytes += r.bytes;
          } else {
            n++;
            bytes += statSync(p).size;
          }
        }
        return { n, bytes };
      };
      const { n, bytes } = walk(dist);
      console.log(`\n[agm] dist 文件数 ${n}，总体积 ${(bytes / 1024 / 1024).toFixed(1)}MB`);
      if (n > 19000) console.warn('[agm] ⚠ 文件数接近 Cloudflare Pages 免费额度 20000');
    },
  };
}

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
  },
  server: { port: 5173, strictPort: false },
  plugins: [previewShim(), checkoutInject(), pixelInject(), distReport()],
});
