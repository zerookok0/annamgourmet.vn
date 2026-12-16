/**
 * src/pages/checkout.js — 结账页逻辑（契约 §4/§5/§6）：金额三处同源、__BP_CART__ 原地 mutate、配送/门店、FB Purchase 挂在 bp:modal-open
 */
import { cart, cartTotals, orderNumber, saveOrder, user, clearCartAfterOrder } from '../lib/store.js';
import { VND, esc } from '../lib/fmt.js';

export const DELIVERY_FEE = 25000;
export const FREE_FROM = 500000;

export function computeTotals() {
  const c = cart();
  const { total } = cartTotals(c);
  const method = localStorage.getItem('agm_ship_method') || 'pickup';
  const fee = method === 'pickup' ? 0 : total >= FREE_FROM ? 0 : DELIVERY_FEE;
  return { sub: total, fee, total: total + fee, method, items: c.items };
}

/* 契约 §5.1：原地 mutate __BP_CART__，三处金额同源 */
export function syncCartBridge() {
  const t = computeTotals();
  const num = orderNumber();
  const c = window.__BP_CART__ || {};
  c.order_number = num;
  c.currency = 'VND';
  c.total = t.total;
  c.total_amount = VND(t.total);
  c.items = t.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price }));
  c.locale = document.documentElement.lang || 'en';
  window.__BP_CART__ = c;

  const el = document.getElementById('bp-total');
  if (el) {
    el.textContent = c.total_amount;
    el.dataset.amount = String(c.total);
    el.dataset.currency = 'VND';
  }
  /* 给 /api/cart 兜底用（connector 读不到全局变量时会回落到该接口） */
  try {
    const meta = encodeURIComponent(
      JSON.stringify({
        order_number: c.order_number,
        currency: c.currency,
        total: c.total,
        total_amount: c.total_amount,
        items: c.items,
        locale: c.locale,
      })
    );
    document.cookie = `agm_cart_meta=${meta}; path=/; SameSite=Lax`;
  } catch (e) {}
  try {
    window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
  } catch (e) {}
  return c;
}

/* 结账 DOM 由 index.html 在解析期注入，这里只做数据填充 */
export function hydrateCheckout() {
  const t = computeTotals();

  const lines = document.getElementById('agm-lines');
  if (lines) {
    lines.innerHTML = t.items.length
      ? t.items
          .map(
            (i) => `<li class="agm-line">
        <img src="${esc(i.img)}" alt="${esc(i.name)}" width="64" height="64">
        <div class="agm-line-info"><span class="agm-line-name">${esc(i.name)}</span><span class="agm-line-qty">Qty: ${i.qty}</span></div>
        <span class="agm-line-price">${VND(i.price * i.qty)}</span></li>`
          )
          .join('')
      : '<li class="agm-line">Your cart is empty</li>';
  }
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  set('agm-sub', VND(t.sub));
  set('agm-fee', t.fee ? VND(t.fee) : 'Free');
  set('agm-grand', VND(t.total));

  const btn = document.getElementById('bp-submit');
  if (btn) {
    const lb = btn.querySelector('.agm-pay-label');
    if (lb) lb.textContent = `Pay ${VND(t.total)}`;
    else btn.textContent = `Pay ${VND(t.total)}`;
  }

  const u = user();
  if (u) {
    const n = document.getElementById('t-name');
    const e = document.getElementById('t-email');
    if (n && !n.value) n.value = `${u.firstname || ''} ${u.lastname || ''}`.trim();
    if (e && !e.value) e.value = u.email || '';
  }

  // 配送方式 / 门店 回填
  const method = t.method;
  document.querySelectorAll('input[name=ship_method]').forEach((r) => (r.checked = r.value === method));
  const pickBox = document.getElementById('agm-store-pick');
  if (pickBox) pickBox.style.display = method === 'pickup' ? '' : 'none';
  const store = localStorage.getItem('agm_store') || 'hcm-est';
  document.querySelectorAll('input[name=pickup_store]').forEach((r) => {
    r.checked = r.value === store;
    const lab = r.closest('.agm-store');
    if (lab) lab.classList.toggle('active', r.value === store);
  });

  syncCartBridge();
}

export function initCheckout() {
  const form = document.getElementById('bp-form');

  const snapshot = () => {
    if (!form) return;
    const t = computeTotals();
    const fd = new FormData(form);
    const pending = {
      order_number: orderNumber(),
      currency: 'VND',
      total: t.total,
      total_amount: VND(t.total),
      items: t.items.map((i) => ({ ...i })),
      customer: {
        name: fd.get('name') || '',
        email: fd.get('email') || '',
        phone: fd.get('phone') || '',
        addr: fd.get('addr') || '',
        city: fd.get('city') || '',
        zip: fd.get('zip') || '',
        country: fd.get('country') || 'VN',
      },
      store: localStorage.getItem('agm_store') || 'hcm-est',
      ship: t.method,
      createdAt: Date.now(),
      status: 'submitted',
    };
    localStorage.setItem('agm_pending_order', JSON.stringify(pending));
    saveOrder(pending);
  };

  if (form) {
    /* 只在冒泡阶段做快照；绝不 preventDefault / stopPropagation（契约 §4.2、§8.13） */
    form.addEventListener('submit', snapshot);
    form.addEventListener('input', () => {
      clearTimeout(window.__agmSnapT);
      window.__agmSnapT = setTimeout(snapshot, 400);
    });
  }

  document.querySelectorAll('input[name=ship_method]').forEach((r) =>
    r.addEventListener('change', () => {
      localStorage.setItem('agm_ship_method', r.value);
      hydrateCheckout();
    })
  );
  document.querySelectorAll('input[name=pickup_store]').forEach((r) =>
    r.addEventListener('change', () => {
      localStorage.setItem('agm_store', r.value);
      document.querySelectorAll('.agm-store').forEach((el) => el.classList.remove('active'));
      const lab = r.closest('.agm-store');
      if (lab) lab.classList.add('active');
      snapshot();
    })
  );

  /* FB 标准购买事件：验证屏弹起的瞬间 */
  let fired = false;
  const firePurchase = (source) => {
    if (fired) return;
    const num = (window.__BP_CART__ && window.__BP_CART__.order_number) || orderNumber();
    const guard = 'agm_purchase_' + num;
    if (localStorage.getItem(guard)) return;
    fired = true;
    localStorage.setItem(guard, '1');
    const t = computeTotals();
    const contents = t.items.map((i) => ({ id: i.sku || i.key, quantity: i.qty, item_price: i.price }));
    try {
      if (typeof window.fbq === 'function') {
        window.fbq(
          'track',
          'Purchase',
          {
            value: t.total,
            currency: 'VND',
            content_type: 'product',
            content_ids: t.items.map((i) => i.sku || i.key),
            contents,
            num_items: t.items.reduce((a, i) => a + i.qty, 0),
            order_id: num,
          },
          { eventID: num }
        );
      }
    } catch (e) {}
    try {
      window.dispatchEvent(new CustomEvent('agm:purchase', { detail: { order_number: num, source } }));
    } catch (e) {}
  };
  window.addEventListener('bp:modal-open', () => firePurchase('modal-open'));
  window.addEventListener('bp:awaiting-panel', () => firePurchase('awaiting-panel'));

  /* 面板回填成功 → 落单 + 清购物车 */
  window.addEventListener('bp:submitted', () => {
    const num = (window.__BP_CART__ && window.__BP_CART__.order_number) || orderNumber();
    try {
      const o = JSON.parse(localStorage.getItem('agm_pending_order') || '{}');
      if (o.order_number === num) {
        saveOrder({ ...o, status: 'paid', paidAt: Date.now() });
        clearCartAfterOrder();
      }
    } catch (e) {}
  });
}
