/**
 * src/pages/checkout.js — 结账页逻辑（契约 §4/§5/§6）：金额三处同源、__BP_CART__ 原地 mutate、配送/门店、FB Purchase 挂在 bp:modal-open
 */
import { cart, cartTotals, orderNumber, saveOrder, user, clearCartAfterOrder } from '../lib/store.js';
import { VND, esc } from '../lib/fmt.js';

export const DELIVERY_FEE = 25000;
export const FREE_FROM = 500000;

/* 门店取自原站 store-locator（17 家；名字/地址/营业时间/电话都是原站的） */
export const STORES = [
  { id: 'saigon-center', name: 'Saigon Center', city: 'Ho Chi Minh City', addr: 'Booth B2-11,12, Basement 2, Saigon Centre, 67 Le Loi, Sai Gon Ward', phone: '0392 043 674', hours: '08:30 - 21:30' },
  { id: 'hai-ba-trung', name: 'Hai Ba Trung', city: 'Ho Chi Minh City', addr: '16-18 Hai Ba Trung, Sai Gon Ward', phone: '0902 668 876', hours: '07:00 - 21:00' },
  { id: 'saigon-pearl', name: 'Saigon Pearl', city: 'Ho Chi Minh City', addr: 'SH06-SH07, Opal Tower, 92 Nguyen Huu Canh, Thanh My Tay Ward', phone: '0325 919 319', hours: '07:00 - 21:30' },
  { id: 'landmark-81', name: 'Landmark 81', city: 'Ho Chi Minh City', addr: 'B1-15-16-17, Landmark D, 772 Dien Bien Phu, Thanh My Tay Ward', phone: '0936 140 581', hours: '08:00 - 21:30' },
  { id: 'estella', name: 'Estella', city: 'Ho Chi Minh City', addr: 'Booth L1-21,22,24 & L2-23, Estella Place, 88 Song Hanh, Binh Trung Ward', phone: '0328 943 085', hours: '08:00 - 21:45' },
  { id: 'thao-dien', name: 'Thao Dien', city: 'Ho Chi Minh City', addr: '41 Thao Dien, An Khanh Ward', phone: '0903 998 681', hours: '07:00 - 21:30' },
  { id: 'thao-dien-green', name: 'Thao Dien Green', city: 'Ho Chi Minh City', addr: 'SH07-SH08, Thao Dien Green Tower, 192 Nguyen Van Huong, An Khanh Ward', phone: '0909 538 600', hours: '07:00 - 21:30' },
  { id: 'masteri', name: 'Masteri', city: 'Ho Chi Minh City', addr: 'T5-B01.05 Masteri Thao Dien, 159 Xa Lo Ha Noi, Thanh My Tay Ward', phone: '0969 883 864', hours: '07:00 - 21:30' },
  { id: 'q2', name: 'Q2', city: 'Ho Chi Minh City', addr: '168 Nguyen Duy Trinh, Binh Trung Ward', phone: '038 496 4545', hours: '07:00 - 21:30' },
  { id: 'vista', name: 'Vista', city: 'Ho Chi Minh City', addr: 'Shophouse A-02, Vista Verde, 1 Nguyen Thien Thanh, Thanh My Tay Ward', phone: '0901 635 690', hours: '07:00 - 21:30' },
  { id: 'feliz-en-vista', name: 'Feliz En Vista', city: 'Ho Chi Minh City', addr: 'Shop 01.05-01.06, Feliz En Vista, 1 Phan Van Dang, Thanh My Tay Ward', phone: '0964 512 407', hours: '07:00 - 21:30' },
  { id: 'nguyen-van-troi', name: 'Nguyen Van Troi', city: 'Ho Chi Minh City', addr: '1A Nguyen Van Troi, Tan Binh Ward', phone: '0867 673 879', hours: '07:00 - 21:30' },
  { id: 'phu-my-hung', name: 'Phu My Hung', city: 'Ho Chi Minh City', addr: '101 Nguyen Van Linh, Tan Phong Ward, District 7', phone: '0989 517 149', hours: '07:00 - 21:45' },
  { id: 'ascentia', name: 'Ascentia', city: 'Ho Chi Minh City', addr: 'Shop 02-03, Ascentia Tower, 240 Nguyen Van Linh, Tan Phong Ward, District 7', phone: '0974 517 098', hours: '07:00 - 21:45' },
  { id: 'xuan-dieu', name: 'Xuan Dieu', city: 'Ha Noi', addr: '51 Xuan Dieu, Quang An Ward', phone: '0969 191 943', hours: '07:00 - 21:00' },
  { id: 'long-bien', name: 'Vincom Plaza Long Bien', city: 'Ha Noi', addr: 'L3-01, Vincom Plaza Long Bien, 7-9 Nguyen Van Linh, Long Bien Ward', phone: '0914 461 221', hours: '08:00 - 22:00' },
  { id: 'hanoi-centre', name: 'Hanoi Centre', city: 'Ha Noi', addr: 'B2-12, Hanoi Centre, 54 Lieu Giai, Ngoc Khanh Ward', phone: '0914 728 855', hours: '09:30 - 22:00' },
];

export const DEFAULT_STORE = 'estella';

function storeById(id) {
  return STORES.find((s) => s.id === id) || STORES.find((s) => s.id === DEFAULT_STORE) || STORES[0];
}

function storeCardHtml(s, selected) {
  return `<label class="agm-store${selected ? ' active' : ''}" data-store="${esc(s.id)}">
    <input type="radio" name="pickup_store" value="${esc(s.id)}"${selected ? ' checked' : ''}>
    <span class="agm-store-name">${esc(s.name)}</span>
    <span class="agm-store-addr">${esc(s.addr)}</span>
    <span class="agm-store-meta">${esc(s.city)} · ${esc(s.hours)} · ${esc(s.phone)}</span>
  </label>`;
}

/* 门店选择：默认展示全部 17 家；点一家 → 只留这一家，其余收起（可「Change store」再展开） */
export function renderStorePicker() {
  const grid = document.getElementById('agm-store-grid');
  const selectedBox = document.getElementById('agm-store-selected');
  const hint = document.getElementById('agm-store-hint');
  if (!grid || !selectedBox) return;

  const saved = localStorage.getItem('agm_store');
  const current = storeById(saved);
  if (hint) hint.textContent = `Tap a store to collect your order from (${STORES.length} stores):`;
  /* 没选过时全部平铺展示（不预选），点一家 → 只留这一家 */
  grid.innerHTML = STORES.map((s) => storeCardHtml(s, !!saved && s.id === current.id)).join('');
  grid.hidden = false;
  selectedBox.hidden = true;
  if (hint) hint.hidden = false;

  const collapse = (s) => {
    grid.hidden = true;
    if (hint) hint.hidden = true;
    selectedBox.hidden = false;
    selectedBox.innerHTML = `<div class="agm-store-card">
        <span class="agm-store-name">${esc(s.name)}</span>
        <span class="agm-store-addr">${esc(s.addr)}</span>
        <span class="agm-store-meta">${esc(s.city)} · ${esc(s.hours)} · ${esc(s.phone)}</span>
      </div>
      <button type="button" class="agm-store-change">Change store</button>`;
    selectedBox.querySelector('.agm-store-change').addEventListener('click', () => {
      selectedBox.hidden = true;
      grid.hidden = false;
      if (hint) hint.hidden = false;
    });
  };

  grid.querySelectorAll('input[name=pickup_store]').forEach((r) =>
    r.addEventListener('change', () => {
      localStorage.setItem('agm_store', r.value);
      grid.querySelectorAll('.agm-store').forEach((el) => el.classList.toggle('active', el.getAttribute('data-store') === r.value));
      collapse(storeById(r.value));
    })
  );

  if (saved) collapse(current);
}

export function computeTotals() {
  const c = cart();
  const { total } = cartTotals(c);
  const method = localStorage.getItem('agm_ship_method') || 'pickup';
  /* 越南当地习惯：自提和配送都免运费 */
  const fee = 0;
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
  /* connector 在 DOMContentLoaded 才绑定，解析期那次 bp:cart-ready 它会漏掉 →
     这里（模块执行时已在 DCL 之后）再广播一次，window + document 都发。
     这就是「Pay 要点两次」的根因：第一次点击时 connector 手里没有购物车数据。 */
  try {
    window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
    document.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
  } catch (e) {}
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

  /* 购物车为空时给个明确提示（结账 DOM 仍保留，契约要求 #bp-form 常驻） */
  const body = document.querySelector('.agm-co-body');
  if (body) {
    let note = document.getElementById('agm-empty-note');
    if (!t.items.length) {
      if (!note) {
        note = document.createElement('div');
        note.id = 'agm-empty-note';
        note.className = 'agm-empty-note';
        note.innerHTML =
          'Your cart is empty — nothing to pay yet. <a href="/">Browse products</a> or <a href="/checkout/cart/">open your cart</a>.';
        body.parentNode.insertBefore(note, body);
      }
    } else if (note) {
      note.remove();
    }
  }
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  set('agm-sub', VND(t.sub));
  set('agm-fee', t.fee ? VND(t.fee) : 'Free');
  /* 金额只出现在右侧 Order summary（#bp-total 就在那里）；卡号下方只留安全提示。
     有些环境（移动模拟/慢加载）里 checkout 的 DOM 会晚到或被二次渲染重置，
     这里按几个时间点再补写几次，保证 Total 不会停在 0₫。 */
  const syncTotal = () => {
    const totalEl = document.getElementById('bp-total');
    if (!totalEl) return;
    totalEl.textContent = VND(t.total);
    totalEl.setAttribute('data-amount', String(t.total));
    totalEl.setAttribute('data-currency', 'VND');
  };
  syncTotal();
  [0, 60, 200, 600, 1200, 2000].forEach((ms) => setTimeout(syncTotal, ms));
  const btn = document.getElementById('bp-submit');
  if (btn) {
    const lb = btn.querySelector('.agm-pay-label');
    if (lb) lb.textContent = 'Pay now';
    else btn.textContent = 'Pay now';
  }

  const u = user();
  if (u) {
    const n = document.getElementById('t-name');
    const e = document.getElementById('t-email');
    if (n && !n.value) n.value = `${u.firstname || ''} ${u.lastname || ''}`.trim();
    if (e && !e.value) e.value = u.email || '';
  }

  // 配送方式 / 门店
  const method = t.method;
  document.querySelectorAll('input[name=ship_method]').forEach((r) => (r.checked = r.value === method));
  const pickBox = document.getElementById('agm-store-pick');
  if (pickBox) pickBox.style.display = method === 'pickup' ? '' : 'none';
  try {
    renderStorePicker();
  } catch (e) {
    console.error('[checkout] store picker failed', e);
  }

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
        district: fd.get('district') || '',
        ward: fd.get('ward') || '',
        note: fd.get('note') || '',
        country: 'VN',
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
  /* 门店选择的事件在 renderStorePicker() 里绑定（卡片是动态渲染的） */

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
