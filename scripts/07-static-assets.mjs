/**
 * scripts/07-static-assets.mjs — 资源脚本 07：补齐外壳/CSS 引用但未下载的静态图（logo、图标、支付图）
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SITE, curlGet, readJson } from './lib/net.mjs';

const PUBLIC = path.join(ROOT, 'public');
const files = [];
const walk = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.(html|css)$/i.test(f.name)) files.push(p);
  }
};
walk(path.join(ROOT, 'src', 'shell'));
walk(path.join(ROOT, 'src', 'styles'));
walk(path.join(PUBLIC, 'css'));

const refs = new Set();
for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8');
  for (const m of txt.matchAll(/(?:src|href)="(\/(?:static|media|pub)\/[^"?#]+)"/g)) refs.add(m[1]);
  for (const m of txt.matchAll(/url\((['"]?)(\/?(?:\.\.\/)*[^)'"]+)\1\)/g)) {
    const v = m[2];
    if (/^data:|^https?:/.test(v)) continue;
    const abs = v.startsWith('/') ? v : '/' + path.posix.normalize(path.posix.join(path.posix.dirname(f.replace(PUBLIC, '')), v)).replace(/^\/+/, '');
    if (/^\/(static|media|pub)\//.test(abs)) refs.add(abs);
  }
}

// 主题 CSS 目录里的静态图（bg 等）
const cssDirs = new Set(files.filter((f) => f.endsWith('.css')).map((f) => path.posix.dirname(f.replace(PUBLIC, '').replace(/\\/g, '/'))));
for (const d of cssDirs) {
  for (const m of [1]) {}
}

const todo = [...refs].filter((p) => {
  const dest = path.join(PUBLIC, decodeURIComponent(p));
  return !(fs.existsSync(dest) && fs.statSync(dest).size > 0);
});

console.log('引用总数', refs.size, '待补', todo.length);
let ok = 0, fail = 0;
for (const p of todo) {
  const url = SITE + encodeURI(p);
  const dest = path.join(PUBLIC, decodeURIComponent(p));
  const { status, buf } = curlGet(url, { referer: SITE + '/', timeout: 40 });
  if (status !== 200 || !buf || !buf.length) {
    fail++;
    continue;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  ok++;
}
console.log('补齐', ok, '失败', fail);
