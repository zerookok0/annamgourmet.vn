/**
 * src/lib/store.js — 本地状态：购物车 / 账户 / 订单 / 愿望清单（localStorage，无后端）
 */
/* 本地状态：购物车 / 账户 / 订单 / 愿望清单（全部 localStorage，无后端） */
const CART = 'agm_cart_v1';
const USER = 'agm_user_v1';
const USERS = 'agm_users_v1';
const ORDERS = 'agm_orders_v1';
const WISH = 'agm_wish_v1';

const read = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
};
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
};

/* ---------------- cart ---------------- */
export function cart() {
  const c = read(CART, { items: [], order_number: '' });
  if (!Array.isArray(c.items)) c.items = [];
  return c;
}

export function saveCart(c) {
  write(CART, c);
  window.dispatchEvent(new CustomEvent('agm:cart-changed', { detail: c }));
  return c;
}

export function orderNumber() {
  const c = cart();
  if (!c.order_number) {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
    c.order_number = `ORD-${ymd}-${rnd}`;
    saveCart(c);
  }
  return c.order_number;
}

export function addToCart(product, qty = 1) {
  orderNumber(); // 确保单号已生成
  const c = cart();
  const key = product.key || product.k || product.slug || product.sku;
  const hit = c.items.find((i) => i.key === key);
  const norm = {
    key,
    name: product.name || product.n || '',
    sku: product.sku || product.s || '',
    price: Number(product.price ?? product.p) || 0,
    img: product.img || product.i || '',
    url: product.url || product.k || '',
    qty,
  };
  if (hit) hit.qty += qty;
  else c.items.push(norm);
  saveCart(c);
  return c;
}

export function setQty(key, qty) {
  const c = cart();
  const it = c.items.find((i) => i.key === key);
  if (it) it.qty = Math.max(1, Math.min(9999, qty | 0 || 1));
  saveCart(c);
  return c;
}

export function removeItem(key) {
  const c = cart();
  c.items = c.items.filter((i) => i.key !== key);
  saveCart(c);
  return c;
}

export function cartTotals(c = cart()) {
  const total = c.items.reduce((a, i) => a + i.price * i.qty, 0);
  const qty = c.items.reduce((a, i) => a + i.qty, 0);
  return { total, qty };
}

export function cartCount() {
  return cartTotals().qty;
}

/* ---------------- auth ---------------- */
export function user() {
  return read(USER, null);
}

export function users() {
  return read(USERS, []);
}

export function login(email, password, remember) {
  const list = users();
  const found = list.find((u) => u.email.toLowerCase() === String(email || '').toLowerCase().trim());
  const profile = found || {
    email: String(email || '').trim(),
    firstname: String(email || '').split('@')[0],
    lastname: '',
    createdAt: Date.now(),
  };
  if (!found) {
    list.push({ ...profile, password });
    write(USERS, list);
  }
  write(USER, { ...profile, remember: !!remember, loginAt: Date.now() });
  window.dispatchEvent(new CustomEvent('agm:auth-changed'));
  return profile;
}

export function register(data) {
  const list = users();
  const email = String(data.email || '').trim();
  if (!list.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    list.push({ ...data, createdAt: Date.now() });
    write(USERS, list);
  }
  write(USER, { email, firstname: data.firstname, lastname: data.lastname, loginAt: Date.now() });
  window.dispatchEvent(new CustomEvent('agm:auth-changed'));
  return data;
}

export function logout() {
  localStorage.removeItem(USER);
  window.dispatchEvent(new CustomEvent('agm:auth-changed'));
}

/* ---------------- orders ---------------- */
export function saveOrder(order) {
  const list = read(ORDERS, []);
  const i = list.findIndex((o) => o.order_number === order.order_number);
  if (i >= 0) list[i] = { ...list[i], ...order };
  else list.unshift(order);
  write(ORDERS, list);
  return order;
}

export function orders() {
  return read(ORDERS, []);
}

export function order(num) {
  return orders().find((o) => o.order_number === num) || null;
}

export function clearCartAfterOrder() {
  const c = cart();
  c.items = [];
  c.order_number = '';
  saveCart(c);
}

/* ---------------- wishlist ---------------- */
export function wishlist() {
  return read(WISH, []);
}

export function toggleWish(product) {
  const list = wishlist();
  const key = product.key || product.k || product.slug;
  const i = list.findIndex((p) => (p.key || p.slug) === key);
  if (i >= 0) list.splice(i, 1);
  else
    list.push({
      key,
      name: product.name || product.n,
      price: product.price ?? product.p,
      img: product.img || product.i,
      url: product.url || product.k,
      sku: product.sku || product.s,
    });
  write(WISH, list);
  window.dispatchEvent(new CustomEvent('agm:wish-changed'));
  return list;
}
