import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CACHE = path.join(ROOT, '.cache');
export const RAW = path.join(CACHE, 'raw');
export const TMP = path.join(CACHE, 'tmp');
export const SITE = 'https://shop.annam-gourmet.com';

fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CURL = process.platform === 'win32' ? 'curl.exe' : 'curl';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let seq = 0;

/** 用 curl 子进程抓取（Node 自带 TLS 指纹会被 Cloudflare 403） */
export function curlGet(url, { referer, timeout = 90 } = {}) {
  const id = `${process.pid}-${seq++}`;
  const body = path.join(TMP, `b${id}.bin`);
  const hdr = path.join(TMP, `h${id}.txt`);
  const args = [
    '-s', '--compressed', '--max-time', String(timeout),
    '-A', UA,
    '-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    '-H', 'Accept-Language: en-US,en;q=0.9',
    '-H', 'Sec-Fetch-Mode: navigate',
    '-H', 'Sec-Fetch-Dest: document',
    '-H', 'Upgrade-Insecure-Requests: 1',
    '-D', hdr,
    '-o', body,
  ];
  if (referer) args.push('-e', referer);
  args.push(url);

  const r = spawnSync(CURL, args, { stdio: 'ignore', windowsHide: true });
  let status = 0;
  let buf = null;
  let headers = '';
  try {
    headers = fs.readFileSync(hdr, 'utf8');
    const m = headers.match(/^HTTP\/[\d.]+ (\d{3})/m);
    status = m ? parseInt(m[1], 10) : 0;
    buf = fs.readFileSync(body);
  } catch {
    status = status || 0;
  }
  try { fs.unlinkSync(body); } catch {}
  try { fs.unlinkSync(hdr); } catch {}
  if (r.error) throw r.error;
  return { status, buf, headers };
}

export async function fetchRaw(url, { retries = 4, timeout = 90, referer } = {}) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    const { status, buf } = curlGet(url, { timeout, referer });
    if (status === 200 && buf && buf.length > 0) return buf;
    if (status === 404) throw Object.assign(new Error('404 ' + url), { noRetry: true, status: 404 });
    if (status === 403 && i === 0) {
      // 偶尔需要一次“热身”请求
      await sleep(1200);
    }
    lastErr = new Error(`HTTP ${status} ${url}`);
    await sleep(1200 * (i + 1) + Math.random() * 700);
  }
  throw lastErr;
}

export async function fetchHtml(url, opts) {
  return (await fetchRaw(url, opts)).toString('utf8');
}

export async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = await worker(items[i], i);
      } catch (e) {
        results[i] = { __error: e.message };
      }
      await sleep(90 + Math.random() * 120);
    }
  });
  await Promise.all(runners);
  return results;
}

export function readJson(p, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJson(p, obj) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(obj, null, 0));
}

export function slugFromUrl(url) {
  try {
    const u = new URL(url);
    return u.pathname.replace(/^\/|\/$/g, '').replace(/\.html$/, '');
  } catch {
    return String(url);
  }
}
