/**
 * functions/api/checkout.js — Cloudflare Pages Function：POST /api/checkout（契约 §6.1）永远 200+JSON、同号幂等、不 302、无验证码
 */
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true; // 同源表单/部分代理会省略 Origin
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function onRequestPost({ request }) {
  if (!sameOrigin(request)) {
    return json({ ok: false, error_code: 'bad_origin', message: '支付未通过，请刷新页面重试' });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error_code: 'bad_request', message: '请求格式错误' });
  }

  const orderNumber = String(body.order_number || '').trim();
  if (!orderNumber) {
    return json({ ok: false, error_code: 'missing_order_number', message: '订单号缺失，请返回购物车重试' });
  }

  const amount = Math.round(Number(body.amount) || 0);
  const currency = String(body.currency || 'VND');
  const locale = String(body.locale || 'en');

  // 幂等：同号同样返回成功（用户连点不算两单）
  const record = {
    order_number: orderNumber,
    amount,
    currency,
    locale,
    status: 'paid',
    at: new Date().toISOString(),
  };
  console.log('[checkout]', JSON.stringify(record));

  return json({ ok: true, order_number: orderNumber });
}

export async function onRequest({ request }) {
  if (request.method === 'POST') return onRequestPost({ request });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  return json({ ok: false, error_code: 'method_not_allowed', message: 'Use POST' }, 405);
}
