/**
 * src/main.js — 前端路由：按 URL 渲染首页/分类/详情/搜索/购物车/结账/账户/订单/CMS
 * 结账路径在解析期就由 index.html 注入 DOM，这里只补数据与事件
 */
import { mountShell, updateHeader, toast } from './ui/shell.js';
import { index, product as loadProduct } from './lib/data.js';
import { productGrid } from './ui/card.js';
import { cartTotals, order, orders, wishlist, cart, addToCart } from './lib/store.js';
import { VND, esc } from './lib/fmt.js';
import { pageView, fbTrack } from './lib/track.js';
import { renderHome, initHome } from './pages/home.js';
import { renderProduct, initProduct, relatedFor } from './pages/product.js';
import { renderCategory, renderSidebar, initCategory } from './pages/category.js';
import { renderCart, initCart } from './pages/cart.js';
import { renderCheckout, initCheckout, syncCartBridge, hydrateCheckout } from './pages/checkout.js';
import { renderLogin, initLogin, renderRegister, initRegister, renderAccount, initAccount } from './pages/auth.js';
import { renderStores, initStores } from './pages/stores.js';

const app = () => document.getElementById('app');

mountShell();

const path = decodeURI(location.pathname);
const search = location.search;

function setContent(html, { wide = false } = {}) {
  const el = app();
  if (!el) return;
  el.innerHTML = html;
  document.body.classList.toggle('agm-wide', wide);
}

function pageTitle(t) {
  document.title = t ? `${t} - Annam Gourmet` : 'Annam Gourmet - Organic Food & Grocery Store';
}

/* ---------------- 结账：DOM 已在解析期注入，这里补数据与事件 ---------------- */
if (/^\/checkout\/?$/.test(path)) {
  pageTitle('Checkout');
  document.body.classList.add('agm-wide');
  try {
    hydrateCheckout();
    initCheckout();
  } catch (e) {
    console.error(e);
  }
  updateHeader();
  /* 解析期与模块期的时序可能不同（connector 也在 DOMContentLoaded 启动），
     这里在 DCL / load 再补一次金额同步，保证三处同源。 */
  document.addEventListener('DOMContentLoaded', () => {
    try {
      hydrateCheckout();
    } catch (e) {}
  });
  setTimeout(() => {
    try {
      hydrateCheckout();
    } catch (e) {}
  }, 0);
  window.addEventListener('load', () => {
    try {
      hydrateCheckout();
    } catch (e) {}
  });
} else {
  boot();
}

async function boot() {
  document.addEventListener('DOMContentLoaded', () => updateHeader());
  try {
    if (path === '/' || path === '/index.html') {
      setContent(renderHome(), { wide: true });
      pageTitle('');
      await initHome();
      pageView();
      return;
    }

    if (/^\/checkout\/cart\/?$/.test(path)) {
      setContent(renderCart());
      pageTitle('Shopping Cart');
      initCart();
      pageView();
      return;
    }

    if (/^\/order\//.test(path)) {
      renderOrderPage(path.split('/order/')[1].replace(/\/$/, ''));
      return;
    }

    if (/^\/catalogsearch\/result\/?$/.test(path)) {
      const q = new URLSearchParams(search).get('q') || '';
      await renderSearch(q);
      return;
    }

    if (/^\/customer\/account\/login\/?$/.test(path)) {
      setContent(renderLogin());
      pageTitle('Customer Login');
      initLogin();
      pageView();
      return;
    }
    if (/^\/customer\/account\/create\/?$/.test(path)) {
      setContent(renderRegister());
      pageTitle('Create New Customer Account');
      initRegister();
      pageView();
      return;
    }
    if (/^\/customer\/account\/logout\/?$/.test(path)) {
      localStorage.removeItem('agm_user_v1');
      location.replace('/');
      return;
    }
    if (/^\/customer\/account\/?$/.test(path)) {
      const html = renderAccount();
      if (html) {
        setContent(html);
        pageTitle('My Account');
        initAccount();
        pageView();
      }
      return;
    }

    /* 门店列表页：原站是 JS 地图组件，静态抓不到内容，这里用门店数据自渲染 */
    if (/^\/store-locator\/?$/.test(path)) {
      setContent(renderStores());
      pageTitle('Our Stores');
      initStores();
      pageView();
      return;
    }

    if (/^\/wishlist\/?$/.test(path)) {
      renderWishlist();
      return;
    }

    // 兜底：商品（/x 或 /x.html）→ 分类 → 条款页 → 404
    // 兼容 Cloudflare Pages 的 clean URL（/x.html 与 /x 都能命中同一商品）
    await renderProductOrCategory();
  } catch (e) {
    console.error(e);
    setContent(`<div class="agm-404"><h1>Something went wrong</h1><p>${esc(e.message)}</p><p><a href="/">Back to homepage</a></p></div>`);
  }
}

async function renderProductOrCategory() {
  const idx = await index();
  const key = path.replace(/\/$/, '');
  const hit = idx.products.find((p) => p.k === key || p.k === key + '.html');
  if (hit) {
    const full = await loadProduct(hit.k);
    if (full) {
      const rel = await relatedFor(full);
      setContent(renderProduct(full, rel));
      pageTitle(full.name);
      initProduct(full);
      fbTrack('ViewContent', {
        content_ids: [full.sku || full.key],
        content_name: full.name,
        content_type: 'product',
        value: full.price,
        currency: 'VND',
      });
      pageView();
      return;
    }
  }

  // 分类
  const slug = path.replace(/^\//, '').replace(/\.html$/, '');
  const cat = (idx.catsFlat || []).find((c) => c.slug === slug) || null;
  if (cat) {
    const items = idx.products.filter((p) => (p.cs || []).includes(slug));
    const p = parseInt(new URLSearchParams(search).get('p') || '1', 10);
    const catsTree = idx.cats || [];
    setContent(
      `<div class="columns"><div class="row">${renderSidebar(catsTree, slug, idx.catsFlat || [])}<div class="agm-cat-main">${renderCategory(
        { cat, items, page: p }
      )}</div></div></div>`
    );
    pageTitle(cat.name);
    initCategory(items);
    pageView();
    return;
  }

  // 条款 / 内容页 → 最后回落 404
  await renderCms();
}

async function renderSearch(q) {
  const idx = await index();
  const needle = norm(q);
  const items = q
    ? idx.products.filter((p) => norm(p.n).includes(needle) || norm(p.s || '').includes(needle) || norm((p.c || []).join(' ')).includes(needle))
    : [];
  const cat = { name: `Search results for: ${q}`, trail: [] };
  setContent(
    `<div class="columns"><div class="row"><div class="agm-cat-main agm-cat-main--full">${renderCategory({ cat, items, page: 1, q })}</div></div></div>`
  );
  pageTitle(`Search results for: ${q}`);
  initCategory(items);
  pageView();
}

function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function render404() {
  setContent(`<div class="agm-404">
    <img src="/static/version1794562742/frontend/Sm/market_agm/en_US/images/icon-404.png" alt="">
    <h1>404</h1><h2>Page not found</h2>
    <p>Check that you typed the address correctly, go back to your previous page or try using site search to find something specific</p>
    <p><a class="action primary" href="/">Back to homepage</a></p>
  </div>`);
  pageTitle('404 Not Found');
  pageView();
}

function renderOrderPage(num) {
  const o = order(num) || {};
  const items = (o.items || [])
    .map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${VND(i.price * i.qty)}</td></tr>`)
    .join('');
  setContent(`<div class="agm-order-success">
    <div class="agm-success-head"><div class="agm-check">✓</div>
      <h1>Thank you for your purchase!</h1>
      <p>Your order number is <strong>${esc(num)}</strong></p>
      <p>We've received your order and will contact you shortly at <strong>${esc((o.customer || {}).email || '')}</strong>.</p>
    </div>
    <div class="agm-success-body">
      <div class="agm-success-block">
        <h2>Order summary</h2>
        <table class="data table"><thead><tr><th>Product</th><th>Qty</th><th>Total</th></tr></thead><tbody>${items || '<tr><td colspan="3">—</td></tr>'}</tbody></table>
        <p class="agm-grand">Grand Total: <strong>${VND(o.total || 0)}</strong></p>
      </div>
      <div class="agm-success-block">
        <h2>${o.ship === 'delivery' ? 'Delivery address' : 'Store pickup'}</h2>
        <p>${o.ship === 'delivery'
          ? [esc((o.customer || {}).addr || ''), esc((o.customer || {}).ward || ''), esc((o.customer || {}).district || ''), esc((o.customer || {}).city || '')]
              .filter(Boolean)
              .join('<br>')
          : esc(o.storeName || o.store || 'HCM - Estella')}</p>
        <h2>Need help?</h2><p>Hotline <a href="tel:1900636431">1900 63 64 31</a></p>
      </div>
    </div>
    <p><a class="action primary" href="/">Continue shopping</a></p>
  </div>`);
  pageTitle('Order ' + num);
  pageView();
}

function renderWishlist() {
  const list = wishlist();
  setContent(`<div class="page-title-wrapper"><h1 class="page-title"><span class="base">My Wish List</span></h1></div>
  ${list.length ? `<ol class="products list items product-items">${list
    .map(
      (p) => `<li class="item product product-item" data-product-key="${esc(p.key)}">
      <div class="product-item-info"><div class="image-grid"><a href="${esc(p.url)}" class="product photo product-item-photo"><span class="product-image-container"><span class="product-image-wrapper"><img class="product-image-photo" src="${esc(p.img)}" width="267" height="267" alt=""></span></span></a></div>
      <div class="product details product-item-details"><strong class="product name product-item-name"><a class="product-item-link" href="${esc(p.url)}">${esc(p.name)}</a></strong>
      <div class="price-box"><span class="price">${VND(p.price)}</span></div>
      <div class="product-item-inner"><div class="product actions product-item-actions"><div class="actions-primary"><form><button class="action tocart primary"><span>Add to Cart</span></button></form></div></div></div></div></div></li>`
    )
    .join('')}</ol>` : '<p class="agm-empty">You have no items in your wish list.</p>'}`);
  pageTitle('My Wish List');
  // 加购
  app().querySelectorAll('.product-item').forEach((li) => {
    const key = li.getAttribute('data-product-key');
    const btn = li.querySelector('button.tocart');
    if (btn)
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const p = await loadProduct(key);
        if (p) {
          addToCart(p, 1);
          toast('Added to cart');
        }
      });
  });
  pageView();
}

async function renderCms() {
  const key = path.replace(/\/$/, '') || '/';
  let data = {};
  try {
    const r = await fetch('/data/cms.json', { cache: 'force-cache' });
    data = await r.json();
  } catch {}
  const page = data[key] || data[key + '/'] || data[path];
  if (!page) return render404();
  setContent(`<div class="cms-page"><div class="page-title-wrapper"><h1 class="page-title"><span class="base">${esc(page.title)}</span></h1></div>
  <div class="cms-content">${page.html}</div></div>`);
  pageTitle(page.title);
  pageView();
}
