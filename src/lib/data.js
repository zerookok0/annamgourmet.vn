/**
 * src/lib/data.js — 数据访问：/data/index.json 全量索引 + /data/d/<分片>.json 商品详情
 */
/* 数据访问：/data/index.json 全量精简索引 + /data/d/<nn>.json 详情分片 */
const cache = new Map();

export async function index() {
  if (cache.has('index')) return cache.get('index');
  const p = fetch('/data/index.json', { cache: 'force-cache' })
    .then((r) => r.json())
    .then((j) => {
      const map = new Map(j.products.map((x) => [x.k, x]));
      j.map = map;
      return j;
    });
  cache.set('index', p);
  return p;
}

export function shardOf(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % 24;
}

export async function product(key) {
  const idx = await index();
  const lite = idx.map.get(key);
  if (!lite) return null;
  const s = shardOf(key);
  const k = 'd' + s;
  if (!cache.has(k)) {
    cache.set(k, fetch(`/data/d/${String(s).padStart(2, '0')}.json`, { cache: 'force-cache' }).then((r) => r.json()));
  }
  const list = await cache.get(k);
  const full = list.find((x) => x.k === key);
  return { ...lite, ...(full || {}), key };
}

export async function productsByCat(slug) {
  const idx = await index();
  return idx.products.filter((p) => (p.cs || []).includes(slug));
}

export async function categories() {
  const idx = await index();
  return idx.cats;
}
