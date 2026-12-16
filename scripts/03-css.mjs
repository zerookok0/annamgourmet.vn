/**
 * scripts/03-css.mjs — 资源脚本 03：主题 CSS 及其 url() 依赖本地化（保持原站路径结构）
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { ROOT, RAW as RAWR, SITE, curlGet } from './lib/net.mjs';

const PUBLIC = path.join(ROOT, 'public');

const localOf = (url) => {
  const u = new URL(url);
  return path.join(PUBLIC, decodeURIComponent(u.pathname));
};

async function download(url, seen) {
  if (seen.has(url)) return null;
  seen.add(url);
  const dest = localOf(url);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return { url, dest, cached: true };
  const { status, buf } = curlGet(url, { referer: SITE + '/', timeout: 60 });
  if (status !== 200 || !buf || !buf.length) {
    console.warn('  ! 下载失败', status, url);
    return null;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  return { url, dest, size: buf.length };
}

function cssUrlsIn(text) {
  const out = new Set();
  const re = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let m;
  while ((m = re.exec(text))) {
    const v = m[1].trim();
    if (!v || v.startsWith('data:') || v.startsWith('#') || v.startsWith('//')) continue;
    out.add(v);
  }
  return [...out];
}

async function main() {
  const htmlFiles = ['sample-home.html', 'sample-cat.html', 'sample-product.html']
    .map((f) => path.join(RAWR, f))
    .filter((f) => fs.existsSync(f));

  const cssSet = new Set();
  const inlineStyles = [];
  for (const f of htmlFiles) {
    const $ = cheerio.load(fs.readFileSync(f, 'utf8'));
    $('link[rel="stylesheet"]').each((_, el) => {
      const href = $(el).attr('href') || '';
      if (!href) return;
      const abs = new URL(href, SITE).href;
      if (!abs.startsWith(SITE)) return; // 跳过 cdn（select2 等）
      cssSet.add(abs);
    });
    $('style').each((_, el) => {
      const t = $(el).html() || '';
      if (t.length > 200) inlineStyles.push(t);
    });
  }
  console.log('CSS 文件:', cssSet.size, '｜内联 style 块:', inlineStyles.length);

  const seen = new Set();
  const queue = [...cssSet];
  const done = [];
  while (queue.length) {
    const url = queue.shift();
    const r = await download(url, seen);
    if (!r) continue;
    done.push(r);
    if (url.endsWith('.css')) {
      const txt = fs.readFileSync(r.dest, 'utf8');
      for (const rel of cssUrlsIn(txt)) {
        let abs;
        try { abs = new URL(rel, url).href; } catch { continue; }
        if (!abs.startsWith(SITE)) continue;
        if (!seen.has(abs)) queue.push(abs);
      }
    }
  }
  console.log('本地化文件数:', done.length);
  console.log('总字节:', (done.reduce((a, b) => a + (b.size || 0), 0) / 1024 / 1024).toFixed(2), 'MB');

  // 内联样式合并（去重后保存，供站点复用关键 CSS）
  const dir = path.join(PUBLIC, 'css');
  fs.mkdirSync(dir, { recursive: true });
  const uniq = [...new Set(inlineStyles)];
  fs.writeFileSync(path.join(dir, 'inline-critical.css'), uniq.join('\n\n'));
  fs.writeFileSync(path.join(ROOT, '.cache', 'css-manifest.json'), JSON.stringify([...cssSet], null, 2));
  console.log('内联 CSS 合并 →', path.join(dir, 'inline-critical.css'), (uniq.join('\n').length / 1024).toFixed(1), 'KB');
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
