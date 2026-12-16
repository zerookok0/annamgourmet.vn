/**
 * scripts/01-crawl-list.mjs — 抓取脚本 01：Sm Mega Menu 分类树 + 全量列表（.cache/raw/list.json）
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { RAW, SITE, fetchHtml, pool, readJson, writeJson, slugFromUrl } from './lib/net.mjs';

const LIST = path.join(RAW, 'list.json');
const CATS = path.join(RAW, 'categories.json');

const abs = (href) => {
  try { return new URL(href, SITE).href.split('#')[0]; } catch { return ''; }
};

function buildTree(html) {
  const $ = cheerio.load(html);
  const rows = [];
  $('nav.sm_megamenu_wrapper_horizontal_menu a').each((_, a) => {
    const $a = $(a);
    const href = $a.attr('href') || '';
    const name = $a.text().replace(/\s+/g, ' ').trim();
    if (!name || !href || /^javascript:/i.test(href) || href === '#') return;
    const url = abs(href);
    if (!url || !url.startsWith(SITE)) return;
    // 只保留分类/CMS 类链接（排除 /customer, /checkout, /wishlist 等）
    if (/\/(customer|checkout|wishlist|sales|catalogsearch|review|cms)\//.test(url)) return;
    let depth = 0;
    let p = $a.parent();
    while (p.length && p[0].tagName !== 'nav') {
      if ((p.attr('class') || '').includes('sm_megamenu_title')) depth++;
      p = p.parent();
    }
    rows.push({ name, url, depth });
  });

  // 组装层级
  const roots = [];
  const stack = [];
  for (const r of rows) {
    const node = { name: r.name, url: r.url, slug: slugFromUrl(r.url), children: [] };
    while (stack.length && stack[stack.length - 1].depth >= r.depth) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(node);
    else roots.push(node);
    stack.push({ depth: r.depth, node });
  }
  // 清理重复节点（同一 url 只保留第一次）
  const seen = new Set();
  const dedupe = (nodes) => nodes.filter((n) => {
    if (seen.has(n.url)) return false;
    seen.add(n.url);
    n.children = dedupe(n.children);
    return true;
  });
  return dedupe(roots);
}

function parseList(html) {
  const $ = cheerio.load(html);
  let total = 0;
  const nums = $('.toolbar-amount .toolbar-number').map((_, e) => parseInt($(e).text().replace(/\D/g, ''), 10) || 0).get();
  if (nums.length >= 3) total = nums[2];
  else if (nums.length) total = nums[nums.length - 1];

  const items = [];
  $('.item.product.product-item').each((_, el) => {
    const $el = $(el);
    const a = $el.find('a.product-item-link').first();
    const url = abs(a.attr('href') || '');
    if (!url) return;
    const imgEl = $el.find('img.product-image-photo').first();
    items.push({
      url,
      name: a.text().replace(/\s+/g, ' ').trim(),
      img: imgEl.attr('data-src') || imgEl.attr('src') || '',
      priceTxt: $el.find('.price-box .price').first().text().trim(),
      oldTxt: $el.find('.old-price .price, .sly-old-price .price').first().text().trim(),
      sku: $el.find('.productsku').first().text().trim(),
      catLabel: $el.find('.product-item-details .categories').first().text().replace(/\s+/g, ' ').trim(),
      labels: $el.find('.label-product').map((_, e) => $(e).text().trim()).get().filter(Boolean),
    });
  });
  return { total, items };
}

const digits = (t) => parseInt(String(t || '').replace(/[^\d]/g, ''), 10) || 0;

async function main() {
  const home = await fetchHtml(SITE + '/');
  fs.writeFileSync(path.join(RAW, 'sample-home.html'), home);
  const tree = buildTree(home);
  writeJson(CATS, tree);

  const flat = [];
  const walk = (nodes, trail) => {
    for (const n of nodes) {
      const t = [...trail, n.name];
      flat.push({ name: n.name, url: n.url, slug: n.slug, trail: t, depth: trail.length });
      if (n.children.length) walk(n.children, t);
    }
  };
  walk(tree, []);
  console.log('导航内分类链接:', flat.length, '｜顶级:', tree.map((t) => t.name).join(' / '));

  const products = new Map();
  let done = 0, zero = 0;

  await pool(flat, 4, async (cat) => {
    let first;
    try {
      first = parseList(await fetchHtml(cat.url));
    } catch (e) {
      console.error('列表失败', cat.url, e.message);
      return;
    }
    cat.total = first.total;
    if (!first.total && !first.items.length) zero++;
    const pages = Math.max(1, Math.ceil((first.total || first.items.length) / 24));
    const all = [...first.items];
    for (let p = 2; p <= pages; p++) {
      const u = cat.url + (cat.url.includes('?') ? '&' : '?') + 'p=' + p;
      try { all.push(...parseList(await fetchHtml(u)).items); } catch (e) { console.error('  分页失败', p, cat.url); }
    }
    done++;
    console.log(`[${done}/${flat.length}] ${cat.name.slice(0, 34).padEnd(34)} 标称 ${String(cat.total).padStart(5)} 抓到 ${String(all.length).padStart(5)}`);
    for (const it of all) {
      const prev = products.get(it.url);
      if (prev) {
        prev.cats = [...new Set([...prev.cats, ...cat.trail])];
        prev.catSlugs = [...new Set([...prev.catSlugs, cat.slug])];
      } else {
        products.set(it.url, {
          url: it.url, slug: slugFromUrl(it.url), name: it.name, sku: it.sku, img: it.img,
          price: digits(it.priceTxt), oldPrice: digits(it.oldTxt),
          priceTxt: it.priceTxt, oldTxt: it.oldTxt,
          catLabel: it.catLabel, labels: it.labels,
          cats: cat.trail, catSlugs: [cat.slug],
        });
      }
    }
  });

  writeJson(CATS, tree);
  writeJson(path.join(RAW, 'categories-flat.json'), flat);
  const list = [...products.values()].sort((a, b) => a.name.localeCompare(b.name));
  writeJson(LIST, list);
  console.log(`\n空分类 ${zero} 个；商品去重 ${list.length} 个 → list.json`);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
