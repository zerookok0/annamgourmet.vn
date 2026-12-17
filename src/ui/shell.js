/**
 * src/ui/shell.js — 站点外壳：注入原站 header/footer/悬浮件，并绑定搜索、菜单、购物车计数、登录态
 */
import headerHtml from '../shell/header.html?raw';
import footerHtml from '../shell/footer.html?raw';
import miscHtml from '../shell/misc.html?raw';
import { cartTotals, cart, user, logout, wishlist, addToCart } from '../lib/store.js';
import { VND } from '../lib/fmt.js';

/* 结账页应付金额（自提 0 运费；配送满 500.000₫ 免运费） */
function computeShipTotal() {
  const { total } = cartTotals(cart());
  const method = localStorage.getItem('agm_ship_method') || 'pickup';
  const fee = method === 'pickup' ? 0 : total >= 500000 ? 0 : 25000;
  return total + fee;
}

export function mountShell() {
  const h = document.getElementById('shell-header');
  if (h) h.innerHTML = headerHtml;
  const f = document.getElementById('shell-footer');
  if (f) f.innerHTML = footerHtml;
  const m = document.getElementById('shell-misc');
  if (m) m.innerHTML = miscHtml;

  wireSearch();
  wireMegaMenu();
  wireMobileNav();
  wireMisc();
  updateHeader();

  window.addEventListener('agm:cart-changed', updateHeader);
  window.addEventListener('agm:auth-changed', updateHeader);
  window.addEventListener('agm:wish-changed', updateHeader);
}

export function updateHeader() {
  const { qty, total } = cartTotals(cart());

  /* 购物车角标：原站 DOM 里有 2 个 .counter-number + 2 个 .price-minicart，
     这里整块重写成「数量徽标 + 小计」，避免出现 “- - 0 0₫” 这种错位 */
  const wrap = document.querySelector('.minicart-wrapper .counter.qty');
  if (wrap) {
    wrap.innerHTML =
      `<span class="counter-number">${qty || 0}</span>` +
      `<span class="price-minicart"><span class="price">${VND(total)}</span></span>`;
    wrap.classList.toggle('empty', !qty);
  }
  const label = document.querySelector('.minicart-wrapper .text .hidden');
  if (label) label.textContent = 'My Cart';

  /* 结账页兜底：金额元素由别处渲染时序决定，这里再同步一次，保证 Total 不会停在 0₫ */
  const bpTotal = document.getElementById('bp-total');
  if (bpTotal) {
    const t = computeShipTotal();
    bpTotal.textContent = VND(t);
    bpTotal.setAttribute('data-amount', String(t));
    bpTotal.setAttribute('data-currency', 'VND');
  }

  const w = document.querySelector('.header.links .link.wishlist .counter.qty');
  if (w) w.textContent = wishlist().length ? `(${wishlist().length})` : '';

  const u = user();
  const auth = document.querySelector('.header.links .authorization-link');
  if (auth) {
    const a = auth.querySelector('a');
    if (u) {
      auth.setAttribute('data-label', 'or');
      a.textContent = 'Sign Out';
      a.setAttribute('href', '/customer/account/logout/');
      auth.classList.add('is-logged');
    } else {
      a.textContent = 'Sign In';
      a.setAttribute('href', '/customer/account/login/');
      auth.classList.remove('is-logged');
    }
  }
  const acc = document.querySelector('.header.links .myaccount-link a');
  if (acc) acc.textContent = u ? `Hi, ${u.firstname || u.email}` : 'My Account';
}

function wireSearch() {
  const form = document.querySelector('#search_mini_form');
  if (!form) return;
  form.setAttribute('action', '/catalogsearch/result/');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = (form.querySelector('input[name=q]') || {}).value || '';
    location.href = '/catalogsearch/result/?q=' + encodeURIComponent(q.trim());
  });
  const input = form.querySelector('#search');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        form.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
  }
}

function wireMegaMenu() {
  document.querySelectorAll('.sm_megamenu_menu > li.parent').forEach((li) => {
    li.addEventListener('mouseenter', () => li.classList.add('sm_megamenu_actived'));
    li.addEventListener('mouseleave', () => li.classList.remove('sm_megamenu_actived'));
    const head = li.querySelector('a.sm_megamenu_head');
    if (head && head.getAttribute('href') === 'javascript:void(0)') {
      head.addEventListener('click', (e) => {
        e.preventDefault();
        li.classList.toggle('sm_megamenu_actived');
      });
    }
  });
  document.querySelectorAll('.btn-sambar').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nav = btn.closest('nav');
      if (nav) nav.classList.toggle('sambar-open');
    });
  });
}

function wireMobileNav() {
  const toggle = document.querySelector('#collapse-button');
  if (toggle) {
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      document.body.classList.toggle('nav-active');
      document.querySelectorAll('.navigation-mobile').forEach((n) => n.classList.toggle('is-open'));
    });
  }
  document.querySelectorAll('.navigation-mobile .touch-button').forEach(() => {});
}

function wireMisc() {
  /* Cookie 提示：选过一次就永久不再弹（localStorage + cookie 双写） */
  const COOKIE_KEY = 'agm_cookie_choice';
  const cookieBox = document.querySelector('.message.global.cookie');
  const hideCookie = () => {
    document.querySelectorAll('.message.global.cookie').forEach((el) => el.remove());
  };
  const remember = (choice) => {
    try {
      localStorage.setItem(COOKIE_KEY, choice);
      const d = new Date(Date.now() + 365 * 24 * 3600 * 1000).toUTCString();
      document.cookie = `user_allowed_save_cookie=${choice === 'allow' ? 1 : 0}; path=/; expires=${d}; SameSite=Lax`;
    } catch (e) {}
    hideCookie();
  };

  let saved = null;
  try {
    saved = localStorage.getItem(COOKIE_KEY);
  } catch (e) {}
  if (saved) hideCookie();
  else if (cookieBox) cookieBox.hidden = false;

  document.querySelectorAll('#btn-cookie-allow, .cookie .action.allow').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      remember('allow');
    })
  );
  document.querySelectorAll('#btn-cookie-refuse, .cookie .action.refuse, .cookie .action.decline').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      remember('refuse');
    })
  );
  // 返回顶部
  document.querySelectorAll('#yt-totop-fix, .back-to-top, .totop').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );
  // 门店切换 / 语言切换：留在本站
  document.querySelectorAll('.switcher-trigger').forEach((t) =>
    t.addEventListener('click', (e) => {
      e.preventDefault();
      const dd = t.parentElement.querySelector('.switcher-dropdown');
      if (dd) dd.classList.toggle('is-open');
    })
  );
  document.querySelectorAll('.switcher-dropdown a[href="/#"]').forEach((a) =>
    a.addEventListener('click', (e) => e.preventDefault())
  );
}

/* 全局加购 / 愿望清单点击代理 */
export function wireGlobalClicks(getProduct) {
  document.addEventListener('click', async (e) => {
    const cartBtn = e.target.closest('button.tocart, .action.tocart');
    if (cartBtn) {
      e.preventDefault();
      const holder = cartBtn.closest('[data-product-key]');
      const key = holder && holder.getAttribute('data-product-key');
      const p = key ? await getProduct(key) : null;
      if (p) {
        addToCart(p, 1);
        toast(`${p.name} 已加入购物车`);
      }
      return;
    }
    const wish = e.target.closest('.towishlist');
    if (wish) {
      e.preventDefault();
      const holder = wish.closest('[data-product-key]');
      const key = holder && holder.getAttribute('data-product-key');
      const p = key ? await getProduct(key) : null;
      if (p) toast('已加入愿望清单');
    }
  });
}

export function toast(msg) {
  let el = document.querySelector('.agm-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'agm-toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('is-show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('is-show'), 2600);
}

export function logoutNow() {
  logout();
  location.href = '/';
}
