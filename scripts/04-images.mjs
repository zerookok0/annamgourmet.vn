/**
 * scripts/04-images.mjs — 资源脚本 04：商品图下载 → webp 900px 压缩 → public/media/i（.cache/img-map.json）
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import sharp from 'sharp';
import { ROOT, RAW, SITE, readJson, writeJson } from './lib/net.mjs';

const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(PUBLIC, 'media', 'i');
const TMP = path.join(ROOT, '.cache', 'imgtmp');
const CFG = path.join(ROOT, '.cache', 'imgcfg');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(CFG, { recursive: true });

const MAPFILE = path.join(ROOT, '.cache', 'img-map.json');
const KEEP = new Set(['.svg', '.gif', '.ico']);
const CURL = process.platform === 'win32' ? 'curl.exe' : 'curl';
const BATCH = 56;
const PARALLEL = 14;

const baseName = (url) => {
  try {
    const u = new URL(url);
    return decodeURIComponent(u.pathname.split('/').pop() || '').split('?')[0];
  } catch { return ''; }
};

const localName = (url) => {
  const b = baseName(url);
  const ext = path.extname(b).toLowerCase();
  const stem = b.slice(0, b.length - ext.length).replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80) || 'img';
  return KEEP.has(ext) ? `${stem}${ext}` : `${stem}.webp`;
};

function collect() {
  const urls = new Set();
  for (const f of ['sample-home.html', 'sample-cat.html', 'sample-product.html']) {
    const p = path.join(RAW, f);
    if (!fs.existsSync(p)) continue;
    const html = fs.readFileSync(p, 'utf8');
    const $ = cheerio.load(html);
    $('img').each((_, el) => {
      for (const attr of ['src', 'data-src', 'data-original']) {
        const v = $(el).attr(attr);
        if (v && /\/media\/|\/pub\//.test(v) && !/lazyloading\/blank/.test(v)) urls.add(new URL(v, SITE).href);
      }
    });
  }
  const list = readJson(path.join(RAW, 'list.json'), []);
  for (const it of list) if (it.img) urls.add(it.img);
  const pdir = path.join(RAW, 'p');
  if (fs.existsSync(pdir)) {
    for (const f of fs.readdirSync(pdir)) {
      if (!f.endsWith('.json')) continue;
      const d = readJson(path.join(pdir, f), null);
      if (!d) continue;
      for (const g of d.gallery || []) urls.add(typeof g === 'string' ? g : g.img);
    }
  }
  return [...urls].filter((u) => /^https?:/.test(u));
}

async function convert(srcFile, destFile, ext, fallbackExt) {
  const buf = fs.readFileSync(srcFile);
  if (!buf.length) throw new Error('empty');
  if (KEEP.has(ext)) {
    fs.writeFileSync(destFile, buf);
    return buf.length;
  }
  const img = sharp(buf, { failOn: 'none' });
  const meta = await img.metadata();
  const w = meta.width || 800;
  const out = w > 900 ? await img.resize({ width: 900, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toBuffer()
    : await img.webp({ quality: 78, effort: 4 }).toBuffer();
  fs.writeFileSync(destFile, out);
  return out.length;
}

async function main() {
  const all = collect();
  const byName = new Map();
  for (const u of all) {
    const n = baseName(u).toLowerCase();
    if (!n) continue;
    if (!byName.has(n)) byName.set(n, []);
    byName.get(n).push(u);
  }
  const map = readJson(MAPFILE, {});
  const jobs = [];
  for (const [n, cands] of byName) {
    const src = cands.find((u) => !/\/cache\//.test(u)) || cands[0];
    const out = path.join(OUT, localName(src));
    for (const u of cands) map[u] = '/media/i/' + path.basename(out);
    if (fs.existsSync(out) && fs.statSync(out).size > 0) continue;
    jobs.push({ src, out, ext: path.extname(baseName(src)).toLowerCase() });
  }
  console.log('图片任务 ' + jobs.length + '（总 ' + byName.size + '，已存在 ' + (byName.size - jobs.length) + '）');
  writeJson(MAPFILE, map);

  let ok = 0, fail = 0, bytes = 0;
  const t0 = Date.now();

  for (let i = 0; i < jobs.length; i += BATCH) {
    const chunk = jobs.slice(i, i + BATCH);
    const cfg = path.join(CFG, `b${i}.cfg`);
    const lines = [
      'user-agent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"',
      'header = "Accept: image/avif,image/webp,image/apng,image/*,*/*;q=0.8"',
      'header = "Accept-Language: en-US,en;q=0.9"',
      'referer = "' + SITE + '/"',
      'silent', 'max-time = 60', 'retry = 1',
      'parallel', 'parallel-max = ' + PARALLEL,
    ];
    chunk.forEach((j, idx) => {
      lines.push('url = "' + j.src + '"');
      lines.push('output = "' + path.join(TMP, `s${i}-${idx}.bin`).replace(/\\/g, '/') + '"');
    });
    fs.writeFileSync(cfg, lines.join('\n'));
    spawnSync(CURL, ['-K', cfg], { stdio: 'ignore', windowsHide: true });
    try { fs.unlinkSync(cfg); } catch {}

    await Promise.all(
      chunk.map(async (j, idx) => {
        const f = path.join(TMP, `s${i}-${idx}.bin`);
        try {
          const size = await convert(f, j.out, j.ext);
          bytes += size;
          ok++;
        } catch (e) {
          fail++;
          try { fs.unlinkSync(j.out); } catch {}
        }
        try { fs.unlinkSync(f); } catch {}
      })
    );

    if (i % (BATCH * 4) === 0) {
      const s = (Date.now() - t0) / 1000;
      console.log('  ' + (i + chunk.length) + '/' + jobs.length + ' ok=' + ok + ' fail=' + fail + ' ' + (ok / s).toFixed(1) + '/s ' + (bytes / 1048576).toFixed(1) + 'MB');
    }
  }

  writeJson(MAPFILE, map);
  const files = fs.readdirSync(OUT).length;
  const total = fs.readdirSync(OUT).reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0);
  console.log('完成 ok=' + ok + ' fail=' + fail + '；目录内 ' + files + ' 个文件，' + (total / 1048576).toFixed(1) + 'MB');
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
