/**
 * src/pages/stores.js — 「Our stores」页：17 家门店（数据同结账页，来自原站 store-locator）
 */
import { STORES } from './checkout.js';
import { esc } from '../lib/fmt.js';
import { cart } from '../lib/store.js';
import { toast } from '../ui/shell.js';

export function renderStores() {
  const cities = [...new Set(STORES.map((s) => s.city))];
  const groups = cities
    .map((city) => {
      const list = STORES.filter((s) => s.city === city);
      return `<section class="agm-stores-group">
        <h2 class="agm-stores-city">${esc(city)} <span class="agm-stores-count">${list.length} stores</span></h2>
        <div class="agm-stores-grid">
          ${list
            .map(
              (s) => `<article class="agm-stores-card" data-store="${esc(s.id)}">
              <h3 class="agm-stores-name">Annam Gourmet · ${esc(s.name)}</h3>
              <p class="agm-stores-addr">${esc(s.addr)}</p>
              <p class="agm-stores-meta"><span class="agm-stores-hours">${esc(s.hours)}</span> · <a href="tel:${esc(s.phone.replace(/\s+/g, ''))}">${esc(s.phone)}</a></p>
              <a class="agm-stores-pick" href="/checkout">Pick up at this store</a>
            </article>`
            )
            .join('')}
        </div>
      </section>`;
    })
    .join('');

  return `<div class="hungvotan_breadcrumbs breadcrumbs"><div class="container"><ul class="items">
      <li class="item home"><a href="/" title="Go to Home Page">Home</a></li>
      <li class="item">Our Stores</li>
    </ul></div></div>
    <div class="page-title-wrapper"><h1 class="page-title"><span class="base">Our Stores</span></h1></div>
    <p class="agm-stores-intro">${STORES.length} stores across Ho Chi Minh City and Ha Noi. Order online and collect in 2 hours — or have it delivered the same day.</p>
    ${groups}`;
}

export function initStores() {
  document.querySelectorAll('.agm-stores-card').forEach((card) => {
    const pick = card.querySelector('.agm-stores-pick');
    if (!pick) return;
    pick.addEventListener('click', (e) => {
      const id = card.getAttribute('data-store');
      try {
        localStorage.setItem('agm_store', id);
        localStorage.setItem('agm_ship_method', 'pickup');
      } catch (err) {}
      /* 购物车为空时不要跳结账页（结账页没东西可付） */
      const items = cart().items;
      if (!items.length) {
        e.preventDefault();
        toast('Your cart is empty — add some products first');
        return;
      }
      toast('Pickup store saved');
    });
  });
}
