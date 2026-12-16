/**
 * scripts/02-crawl-products.mjs — 抓取脚本 02：4874 个商品详情（curl 并行批处理，.cache/raw/p/*.json）
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import { RAW, SITE, readJson, writeJson } from './lib/net.mjs';

const LIST = path.join(RAW, 'list.json');
const PDIR = path.join(RAW, 'p');
const HDIR = path.join(RAW, 'html');
const CDIR = path.join(RAW, 'cfg');
fs.mkdirSync(PDIR, { recursive: true });
fs.mkdirSync(HDIR, { recursive: true });
fs.mkdirSync(CDIR, { recursive: true });

const BATCH = 48;
const PARALLEL = 8;
const CURL = process.platform === 'win32' ? 'curl.exe' : 'curl';

const safeKey = (item) => {
  let p;
  try { p = new URL(item.url).pathname; } catch { p = item.slug || item.sku || 'x'; }
  return p.replace(/^\/+/, '').replace(/\.html$/, '').replace(/[^\w.-]+/g, '_') || item.sku || Math.random().toString(36).slice(2);
};

const num = (t) => parseInt(String(t || '').replace(/[^\d]/g, ''), 10) || 0;

function cleanHtml(html) {
  if (!html) return '';
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+="[^"]*"/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseProduct(html, listItem) {
  const $ = cheerio.load(html);
  const out = {};

  out.name = $('.product-info-main .page-title .base').first().text().trim() || $('h1.page-title').first().text().trim() || listItem.name;
  out.sku = $('.product-info-stock-sku .product.attribute.sku .value').first().text().trim() || listItem.sku;
  out.formSku = $('form[data-product-sku]').first().attr('data-product-sku') || '';

  const priceBox = $('.product-info-main .price-box').first();
  if (priceBox.length) {
    out.price = num(priceBox.find('[data-price-type="finalPrice"] .price, .normal-price .price').first().text());
    const old = priceBox.find('.old-price .price').first();
    out.oldPrice = old.length ? num(old.text()) : 0;
  }
  if (!out.price) out.price = listItem.price;
  if (!out.oldPrice) out.oldPrice = listItem.oldPrice;
  out.priceTxt = (out.price ? out.price.toLocaleString('de-DE') : '') + '₫';
  out.oldTxt = out.oldPrice ? out.oldPrice.toLocaleString('de-DE') + '₫' : '';

  const brand = $('.product-info-brand .hungvotan_attribute .value').first().text().trim() ||
    $('.product-info-brand .product.attribute .value').first().text().trim();
  out.brand = brand && !/^default$/i.test(brand) ? brand : '';

  const crumbs = [];
  $('.breadcrumbs ul.items li').each((_, li) => {
    const $li = $(li);
    if ($li.hasClass('home') || $li.hasClass('product')) return;
    const name = $li.text().replace(/\s+/g, ' ').trim();
    if (!name) return;
    const href = $li.find('a').attr('href') || '';
    crumbs.push({ name, slug: href ? href.replace(SITE, '').replace(/^\//, '').replace(/\.html$/, '') : '' });
  });
  out.crumbs = crumbs;
  out.catLabel = crumbs.length ? crumbs[crumbs.length - 1].name : listItem.catLabel;

  // 图集
  const gallery = [];
  const gi = html.indexOf('"mage/gallery/gallery"');
  if (gi > 0) {
    const ds = html.indexOf('"data":', gi);
    const arrStart = html.indexOf('[', ds);
    let depth = 0, end = arrStart;
    for (let i = arrStart; i < html.length; i++) {
      const c = html[i];
      if (c === '[') depth++;
      else if (c === ']') { depth--; if (!depth) { end = i; break; } }
    }
    const raw = html.slice(arrStart, end + 1);
    try {
      const arr = JSON.parse(raw.replace(/\\\//g, '/'));
      for (const g of arr) {
        if (g.type && g.type !== 'image') continue;
        const u = g.img || g.full;
        if (u) gallery.push(u);
      }
    } catch {
      const re = /"img":"([^"]+)"/g;
      let m;
      while ((m = re.exec(raw))) gallery.push(m[1].replace(/\\\//g, '/'));
    }
  }
  out.gallery = [...new Set(gallery)];

  // 详情 tab
  const sections = [];
  $('.agm-pd-section').each((_, el) => {
    sections.push({
      id: $(el).attr('id') || '',
      title: $(el).find('.agm-pd-section-title').first().text().trim() || '',
      html: cleanHtml($(el).find('.product.attribute').first().html() || ''),
    });
  });
  out.sections = sections.filter((s) => s.html);
  out.descriptionHtml = (out.sections.find((s) => s.id === 'description') || {}).html || '';

  // 评分
  const summary = $('.product-reviews-summary').first();
  const rt = summary.find('.rating-result').attr('title') || '';
  out.rating = rt ? parseInt(rt, 10) : 0;
  out.reviewText = summary.find('.reviews-actions a').text().trim();
  out.reviewCount = parseInt(((out.reviewText.match(/([\d,]+)/) || [])[1] || '0').replace(/,/g, ''), 10);

  const avail = $('.availability.only').first().text().replace(/\s+/g, ' ').trim();
  out.availability = avail && !/%1/.test(avail) ? avail : '';

  const swatch = [];
  $('.swatch-attribute').each((_, el) => {
    const label = $(el).find('.swatch-attribute-label').first().text().trim();
    const options = $(el).find('.swatch-option').map((_, o) => ($(o).attr('aria-label') || $(o).text().trim())).get().filter(Boolean);
    if (label && options.length) swatch.push({ label, options });
  });
  out.swatch = swatch;

  return out;
}

function buildCfg(items, tag) {
  const lines = [
    'user-agent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"',
    'header = "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"',
    'header = "Accept-Language: en-US,en;q=0.9"',
    'header = "Sec-Fetch-Mode: navigate"',
    'header = "Sec-Fetch-Dest: document"',
    'referer = "' + SITE + '/"',
    'compressed', 'silent', 'max-time = 70', 'retry = 1', 'retry-delay = 1',
    'parallel', `parallel-max = ${PARALLEL}`,
  ];
  items.forEach((it, i) => {
    lines.push(`url = "${it.url}"`);
    lines.push(`output = "${path.join(HDIR, tag + '-' + i + '.html').replace(/\\/g, '/')}"`);
  });
  const f = path.join(CDIR, tag + '.cfg');
  fs.writeFileSync(f, lines.join('\n'));
  return f;
}

function isBad(html) {
  if (!html || html.length < 2000) return true;
  if (/Just a moment\.\.\.|_cf_chl_opt|503 Backend fetch failed|Access denied/i.test(html.slice(0, 3000))) return true;
  return false;
}

async function runBatch(items, tag) {
  const cfg = buildCfg(items, tag);
  spawnSync(CURL, ['-K', cfg], { stdio: 'ignore', windowsHide: true });
  let ok = 0, bad = 0;
  items.forEach((it, i) => {
    const hf = path.join(HDIR, `${tag}-${i}.html`);
    let html = '';
    try { html = fs.readFileSync(hf, 'utf8'); } catch {}
    try { fs.unlinkSync(hf); } catch {}
    if (isBad(html)) { bad++; return; }
    try {
      const key = safeKey(it);
      writeJson(path.join(PDIR, key + '.json'), { ...it, ...parseProduct(html, it), key });
      ok++;
    } catch (e) {
      bad++;
    }
  });
  try { fs.unlinkSync(cfg); } catch {}
  return { ok, bad };
}

async function main() {
  const list = readJson(LIST, []);
  if (!list.length) throw new Error('先跑 01-crawl-list.mjs');
  const todo = list.filter((it) => !fs.existsSync(path.join(PDIR, safeKey(it) + '.json')));
  console.log(`待抓 ${todo.length} / 总 ${list.length}`);

  let ok = 0, bad = 0;
  const t0 = Date.now();
  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));

  const CONC_BATCH = 2;
  let idx = 0;
  const runner = async () => {
    while (idx < batches.length) {
      const b = batches[idx++];
      const r = await runBatch(b, 'b' + idx);
      ok += r.ok; bad += r.bad;
      const n = ok + bad;
      const s = (Date.now() - t0) / 1000;
      console.log(`[${n}] ok=${ok} bad=${bad} ${(n / s).toFixed(2)}/s 剩余 ${todo.length - n}`);
    }
  };
  await Promise.all(Array.from({ length: CONC_BATCH }, runner));
  console.log(`\n完成 ok=${ok} bad=${bad} 用时 ${((Date.now() - t0) / 60000).toFixed(1)} 分钟`);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
