/**
 * functions/api/cart.js — Cloudflare Pages Function：GET /api/cart（契约 §5.2，__BP_CART__ 的兜底，结构与之一致）
 */
const EMPTY = {
  order_number: '',
  currency: 'VND',
  total: 0,
  total_amount: '0₫',
  items: [],
  locale: 'en',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': 'same-origin',
    },
  });

function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return '';
}

export async function onRequestGet({ request }) {
  try {
    const raw = readCookie(request, 'agm_cart_meta');
    if (!raw) return json(EMPTY);
    const meta = JSON.parse(raw);
    return json({
      order_number: String(meta.order_number || ''),
      currency: String(meta.currency || 'VND'),
      total: Math.round(Number(meta.total) || 0),
      total_amount: String(meta.total_amount || '0₫'),
      items: Array.isArray(meta.items)
        ? meta.items.map((i) => ({ name: String(i.name || ''), qty: Number(i.qty) || 1, price: Math.round(Number(i.price) || 0) }))
        : [],
      locale: String(meta.locale || 'en'),
    });
  } catch (e) {
    return json(EMPTY);
  }
}

export async function onRequest({ request }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': 'same-origin',
        'Access-Control-Allow-Methods': 'GET,OPTIONS',
        'Access-Control-Allow-Headers': 'content-type',
      },
    });
  }
  if (request.method === 'GET') return onRequestGet({ request });
  return json({ ok: false, error_code: 'method_not_allowed', message: 'Use GET' }, 405);
}
