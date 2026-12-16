/**
 * scripts/06-data.mjs — 数据脚本 06：装配 public/data/index.json + 24 个详情分片 + cms.json（20 个条款页）
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { ROOT, RAW, SITE, fetchHtml, readJson, writeJson, pool } from './lib/net.mjs';

const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(PUBLIC, 'data');
const PDIR = path.join(RAW, 'p');

const imgMap = readJson(path.join(ROOT, '.cache', 'img-map.json'), {});
const catsTree = readJson(path.join(RAW, 'categories.json'), []);
const catsFlat = readJson(path.join(RAW, 'categories-flat.json'), []);
const list = readJson(path.join(RAW, 'list.json'), []);

const KEEP = new Set(['.svg', '.gif', '.ico']);
function localNameOf(url) {
  let b = '';
  try { b = decodeURIComponent(new URL(url).pathname.split('/').pop() || '').split('?')[0]; } catch { return ''; }
  const ext = path.extname(b).toLowerCase();
  const stem = b.slice(0, b.length - ext.length).replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80) || 'img';
  return KEEP.has(ext) ? `${stem}${ext}` : `${stem}.webp`;
}

const pick = (url) => {
  if (!url) return '';
  if (imgMap[url]) return imgMap[url];
  const bare = url.replace(SITE, '');
  if (imgMap[bare]) return imgMap[bare];
  if (imgMap[SITE + bare]) return imgMap[SITE + bare];
  const name = localNameOf(url);
  if (name && fs.existsSync(path.join(PUBLIC, 'media', 'i', name))) return '/media/i/' + name;
  return url; // 兜底：远程直连（CSP img-src 已放行 https:）
};

const keyOf = (p) => {
  try { return new URL(p.url).pathname; } catch { return '/' + (p.slug || p.sku) + '.html'; }
};
const lk = (k) => String(k || '').replace(/\.html$/, '');

const num = (n) => Math.round(Number(n) || 0);

function buildCats() {
  const flat = catsFlat
    .filter((c) => c.slug && /\.html$/.test(c.url))
    .map((c) => ({ name: c.name, slug: c.slug, url: `/${c.slug}.html`, depth: c.depth, total: c.total || 0 }));
  // 用 slug 层级重建树（比导航节点更可靠）
  const bySlug = new Map(flat.map((c) => [c.slug, { ...c, children: [] }]));
  const roots = [];
  for (const c of bySlug.values()) {
    const parentSlug = c.slug.split('/').slice(0, -1).join('/');
    const parent = parentSlug ? bySlug.get(parentSlug) : null;
    if (parent) parent.children.push(c);
    else roots.push(c);
  }
  return { tree: roots, flat };
}

function readDetails() {
  const map = new Map();
  if (!fs.existsSync(PDIR)) return map;
  for (const f of fs.readdirSync(PDIR)) {
    if (!f.endsWith('.json')) continue;
    const d = readJson(path.join(PDIR, f), null);
    if (!d) continue;
    const k = d.key ? lk('/' + d.key.replace(/^\/+/, '')) : lk(keyOf(d));
    map.set(k, d);
  }
  return map;
}

async function crawlCms() {
  const urls = [
    '/terms-and-conditions', '/privacy-policy', '/delivery-policy', '/return-and-refund-policy',
    '/faq', '/payment-methods', '/our-story', '/store-locator', '/loyalty-program', '/services',
    '/gift-voucher', '/contact', '/bang-cong-bo-san-pham', '/zerowaste', '/catering',
    '/festivehamper', '/lounge-menu', '/combo-lounge-menu', '/collection.html', '/blog',
  ];
  const out = {};
  await pool(urls, 4, async (u) => {
    try {
      const html = await fetchHtml(SITE + u, { referer: SITE + '/' });
      const $ = cheerio.load(html);
      $('script, style, form, noscript').remove();
      const title = $('h1.page-title .base, h1.page-title').first().text().trim() || ($('title').text().split('-')[0] || '').trim();
      const body = $('.column.main').first();
      const node = body.length ? body : $('main.page-main');
      node.find('script, style, form, noscript, .block.filter, .sidebar').remove();
      node.find('*').each((_, el) => {
        const $el = $(el);
        ['data-mage-init', 'data-bind', 'data-role', 'data-action', 'data-post'].forEach((a) => $el.removeAttr(a));
      });
      node.find('a[href]').each((_, el) => {
        const $el = $(el);
        const href = $el.attr('href') || '';
        if (!href || href.startsWith('javascript:')) return;
        try {
          const abs = new URL(href, SITE);
          $el.attr('href', abs.origin === SITE ? abs.pathname + abs.search : href);
        } catch {}
      });
      node.find('img').each((_, el) => {
        const $el = $(el);
        const src = $el.attr('data-src') || $el.attr('src') || '';
        if (!src) return;
        const abs = src.startsWith('http') ? src : new URL(src, SITE).href;
        $el.attr('src', pick(abs));
        $el.removeAttr('data-src');
      });
      let html2 = $.html(node);
      html2 = html2.replace(/<\/?(div|main)[^>]*class="(column main|page-main[^"]*)"[^>]*>/g, (m) => m);
      out[u] = { title, html: html2 };
    } catch (e) {
      console.warn('CMS 抓取失败', u, e.message);
    }
  });
  return out;
}

async function main() {
  console.log('list', list.length);
  const details = readDetails();
  console.log('详情 JSON', details.size);

  const { tree, flat } = buildCats();

  const products = [];
  const shards = Array.from({ length: 24 }, () => []);

  for (const item of list) {
    const k = keyOf(item);
    const d = details.get(lk(k)) || {};
    const galleryRaw = (d.gallery || []).map((g) => (typeof g === 'string' ? g : g.img || g.full || g.thumb || '')).filter(Boolean);
    const gallery = galleryRaw.map(pick).filter(Boolean);
    // 列表页大量是 placeholder 图，详情页图集优先
    const listImg = pick(item.img);
    const isPlaceholder = !listImg || /placeholder|Default_product_picture/i.test(listImg);
    const img = gallery[0] || (isPlaceholder ? '' : listImg) || listImg || '';
    const rec = {
      k,
      n: d.name || item.name || item.sku || k,
      s: item.sku || d.sku || '',
      p: num(d.price || item.price),
      o: num(d.oldPrice || item.oldPrice),
      i: img,
      c: (item.cats || []).filter((x) => x !== 'Home'),
      cs: item.catSlugs || [],
      r: d.rating || 0,
      rc: d.reviewCount || 0,
      l: item.labels || [],
      catLabel: item.catLabel || d.catLabel || '',
    };
    products.push(rec);

    if (gallery.length || d.sections || d.descriptionHtml) {
      let h = 0;
      for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
      const shard = h % 24;
      shards[shard].push({
        k,
        gallery: gallery.length ? gallery : (img ? [img] : []),
        sections: d.sections || [],
        descriptionHtml: d.descriptionHtml || '',
        brand: d.brand || '',
        crumbs: d.crumbs || [],
        availability: d.availability || '',
        swatch: d.swatch || [],
        price: rec.p,
        oldPrice: rec.o,
        name: rec.n,
        sku: rec.s,
      });
    }
  }

  products.sort((a, b) => a.n.localeCompare(b.n));
  writeJson(path.join(DATA, 'index.json'), {
    generatedAt: new Date().toISOString(),
    currency: 'VND',
    count: products.length,
    products,
    cats: tree,
    catsFlat: flat,
  });

  fs.mkdirSync(path.join(DATA, 'd'), { recursive: true });
  for (let i = 0; i < 24; i++) {
    writeJson(path.join(DATA, 'd', String(i).padStart(2, '0') + '.json'), shards[i]);
  }
  const bytes = fs.statSync(path.join(DATA, 'index.json')).size;
  console.log('index.json', (bytes / 1024).toFixed(0) + 'KB', 'products', products.length);
  console.log('shards', shards.map((s) => s.length).join(','));

  const cms = await crawlCms();
  writeJson(path.join(DATA, 'cms.json'), cms);
  console.log('cms pages', Object.keys(cms).length);

  // 图片兜底统计
  const remote = products.filter((p) => /^https?:/.test(p.i)).length;
  console.log('仍走远程的图片:', remote);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
