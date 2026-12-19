/**
 * src/pages/home.js — 首页：复用原站 .home-page-12 片段 + 轮播/分区 tab/加购
 */
import homeHtml from '../shell/home.html?raw';
import { addToCart, toggleWish } from '../lib/store.js';
import { toast } from '../ui/shell.js';
import { index } from '../lib/data.js';
import { productCard } from '../ui/card.js';

export function renderHome() {
  return homeHtml;
}

export async function initHome() {
  const idx = await index();
  const byKey = new Map(idx.products.map((p) => [p.k, p]));

  // 给首页商品卡补 data-product-key（原站首页 HTML 是静态的）
  document.querySelectorAll('.product-item').forEach((li) => {
    if (li.getAttribute('data-product-key')) return;
    const a = li.querySelector('a.product-item-link, a.product.photo');
    if (!a) return;
    const key = new URL(a.getAttribute('href'), location.origin).pathname;
    if (byKey.has(key)) li.setAttribute('data-product-key', key);
  });

  // 轮播
  document.querySelectorAll('.owl-carousel').forEach(initCarousel);

  // HIGHLIGHT PRODUCT 各分区（原站是 AJAX 拉的，这里用本地数据填充）
  document.querySelectorAll('.sm-listing-tabs').forEach((box) => fillListingTabs(box, idx));

  // 推荐区
  document.querySelectorAll('.recommandation-ajax-container').forEach((box) => {
    const picks = idx.products.filter((p) => (p.cs || []).includes('beverages')).slice(0, 6);
    box.innerHTML = `<div class="title-home-page"><span>YOU MAY ALSO LIKE</span></div>
      <div class="products wrapper grid"><ol class="products list items product-items">${picks
        .map((p) => productCard(p))
        .join('')}</ol></div>`;
    box.classList.remove('lazyload-container');
  });

  // 首页加购按钮（原站结构是 form > button.tocart）
  document.querySelectorAll('button.tocart, .action.tocart').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const li = btn.closest('.product-item');
      const key = li && li.getAttribute('data-product-key');
      const p = key && byKey.get(key);
      if (p) {
        addToCart(p, 1);
        toast(`${p.name} added to cart`);
      }
    });
  });
  document.querySelectorAll('.towishlist').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const li = a.closest('.product-item');
      const key = li && li.getAttribute('data-product-key');
      const p = key && byKey.get(key);
      if (p) {
        toggleWish(p);
        toast('Added to wishlist');
      }
    })
  );
}

function slugOf(href) {
  try {
    return new URL(href, location.origin).pathname.replace(/^\//, '').replace(/\.html$/, '');
  } catch {
    return '';
  }
}

function fillListingTabs(box, idx) {
  const tabLinks = [...box.querySelectorAll('.ltabs-tabs-custom li a')];
  if (!tabLinks.length) return;
  const container = box.querySelector('.ltabs-items-container');
  if (!container) return;

  const panes = tabLinks.map((a) => {
    const slug = slugOf(a.getAttribute('href'));
    let items = idx.products.filter((p) => (p.cs || []).includes(slug));
    if (items.length < 4) items = idx.products.filter((p) => (p.c || []).some((c) => c.toUpperCase() === a.textContent.trim().toUpperCase()));
    if (!items.length) items = idx.products.slice(0, 8);
    return items.slice(0, 8);
  });

  container.innerHTML = panes
    .map(
      (items, i) => `<div class="ltabs-items${i === 0 ? ' ltabs-items-selected' : ''}" data-pane="${i}">
      <div class="ltabs-items-inner"><div class="products wrapper grid"><ol class="products list items product-items">${items
        .map((p) => productCard(p))
        .join('')}</ol></div></div></div>`
    )
    .join('');

  box.classList.remove('ltabs-loading-first', 'ltabs-loading');
  const sk = box.querySelector('.ltabs-loading-css');
  if (sk) sk.remove();

  tabLinks.forEach((a, i) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      box.querySelectorAll('.ltabs-items').forEach((p) => p.classList.remove('ltabs-items-selected'));
      const pane = box.querySelector(`[data-pane="${i}"]`);
      if (pane) pane.classList.add('ltabs-items-selected');
      box.querySelectorAll('.ltabs-tabs-custom li').forEach((li) => li.classList.remove('tabactive'));
      a.closest('li').classList.add('tabactive');
    });
  });
  const first = box.querySelector('.ltabs-tabs-custom li');
  if (first) first.classList.add('tabactive');

  box.querySelectorAll('.product-item').forEach((li) => {
    const a = li.querySelector('a.product-item-link');
    if (a) li.setAttribute('data-product-key', new URL(a.getAttribute('href'), location.origin).pathname);
  });
}

function initCarousel(root) {
  const items = [...root.children].filter((el) => el.nodeType === 1);
  if (items.length < 2) return;
  root.classList.add('agm-carousel');
  root.style.position = 'relative';
  root.style.overflow = 'hidden';
  const track = document.createElement('div');
  track.className = 'agm-carousel-track';
  track.style.cssText = 'display:flex;width:100%;transition:transform .45s ease;will-change:transform';
  items.forEach((el) => {
    el.style.cssText = 'flex:0 0 100%;width:100%;min-width:100%;max-width:100%;box-sizing:border-box';
    track.appendChild(el);
  });
  root.appendChild(track);

  let i = 0;
  const dotEls = [];
  const go = (n) => {
    i = (n + items.length) % items.length;
    track.style.transform = `translateX(-${i * 100}%)`;
    dotEls.forEach((d, k) => d.classList.toggle('active', k === i));
  };
  const dots = document.createElement('div');
  dots.className = 'agm-carousel-dots';
  items.forEach((_, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.addEventListener('click', () => go(k));
    dots.appendChild(b);
    dotEls.push(b);
  });
  root.appendChild(dots);
  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'agm-carousel-nav prev';
  prev.innerHTML = '‹';
  prev.addEventListener('click', () => go(i - 1));
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'agm-carousel-nav next';
  next.innerHTML = '›';
  next.addEventListener('click', () => go(i + 1));
  root.appendChild(prev);
  root.appendChild(next);
  go(0);
  let timer = setInterval(() => go(i + 1), 6000);
  root.addEventListener('mouseenter', () => clearInterval(timer));
  root.addEventListener('mouseleave', () => (timer = setInterval(() => go(i + 1), 6000)));
}
