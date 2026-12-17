/**
 * scripts/08-add-categories.mjs — 补齐导航里第三级分类（首轮抓取只到二级）
 * 用法: node scripts/08-add-categories.mjs
 * 会：抓这些分类的商品列表 → 合并进 list.json 的 catSlugs/cats → 追加 categories-flat.json
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { ROOT, RAW, SITE, fetchHtml, pool, readJson, writeJson, slugFromUrl } from './lib/net.mjs';

const LIST = path.join(RAW, 'list.json');
const FLAT = path.join(RAW, 'categories-flat.json');

/* 从线上审计得到的 7 个漏抓分类（名字 → 路径） */
const TARGETS = [
  ['CHOCOLATE BISCUITS', '/sweet-grocery/biscuits-and-cakes/chocolate-biscuits.html', ['SWEET GROCERY', 'BISCUITS AND CAKES']],
  ['CHRISTMAS BISCUITS', '/sweet-grocery/biscuits-and-cakes/christmas-biscuits.html', ['SWEET GROCERY', 'BISCUITS AND CAKES']],
  ['CHOCOLATE BAR', '/sweet-grocery/chocolate-and-confectionery/chocolate-bar.html', ['SWEET GROCERY', 'CHOCOLATE AND CONFECTIONERY']],
  ['MELON FRUITS', '/fresh-food/fruits/melon-fruits.html', ['FRESH FOOD', 'FRUITS']],
  ['MUSHROOM', '/fresh-food/vegetables/mushroom.html', ['FRESH FOOD', 'VEGETABLES']],
  ['POTATO', '/fresh-food/vegetables/potato.html', ['FRESH FOOD', 'VEGETABLES']],
  ['GREEN LEAF', '/fresh-food/vegetables/green-leaf.html', ['FRESH FOOD', 'VEGETABLES']],
];

const digits = (t) => parseInt(String(t || '').replace(/[^\d]/g, ''), 10) || 0;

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
    const href = a.attr('href');
    if (!href) return;
    const imgEl = $el.find('img.product-image-photo').first();
    items.push({
      url: new URL(href, SITE).href.split('#')[0],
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

const list = readJson(LIST, []);
const flat = readJson(FLAT, []);
const byUrl = new Map(list.map((p) => [p.url, p]));
let addedProducts = 0;

for (const [name, urlPath, parents] of TARGETS) {
  const url = SITE + urlPath;
  const slug = urlPath.replace(/^\//, '').replace(/\.html$/, '');
  let first;
  try {
    first = parseList(await fetchHtml(url));
  } catch (e) {
    console.log('抓取失败', urlPath, e.message);
    continue;
  }
  const pages = Math.max(1, Math.ceil((first.total || first.items.length) / 24));
  const all = [...first.items];
  for (let p = 2; p <= pages; p++) {
    try {
      all.push(...parseList(await fetchHtml(url + '?p=' + p)).items);
    } catch {}
  }
  console.log(`${name.padEnd(22)} 标称 ${String(first.total).padStart(4)} 抓到 ${all.length}`);

  const trail = [...parents, name];
  for (const it of all) {
    const prev = byUrl.get(it.url);
    if (prev) {
      prev.cats = [...new Set([...(prev.cats || []), ...trail])];
      prev.catSlugs = [...new Set([...(prev.catSlugs || []), slug])];
    } else {
      const rec = {
        url: it.url,
        slug: slugFromUrl(it.url),
        name: it.name,
        sku: it.sku,
        img: it.img,
        price: digits(it.priceTxt),
        oldPrice: digits(it.oldTxt),
        priceTxt: it.priceTxt,
        oldTxt: it.oldTxt,
        catLabel: it.catLabel,
        labels: it.labels,
        cats: trail,
        catSlugs: [slug],
      };
      list.push(rec);
      byUrl.set(it.url, rec);
      addedProducts++;
    }
  }

  if (!flat.some((c) => c.slug === slug)) {
    flat.push({ name, url, slug, trail, depth: parents.length, total: first.total || all.length });
  }
}

writeJson(LIST, list);
writeJson(FLAT, flat);
console.log(`\n合并完成：新增商品 ${addedProducts}，分类总数 ${flat.length}，商品总数 ${list.length}`);
