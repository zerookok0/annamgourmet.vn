/**
 * src/pages/cart.js — 购物车页：数量增减、删除、小计、去结账
 */
import { cart, setQty, removeItem, cartTotals } from '../lib/store.js';
import { VND, esc } from '../lib/fmt.js';
import { computeTotals } from './checkout.js';

export function renderCart() {
  const c = cart();
  if (!c.items.length) {
    return `<div class="page-title-wrapper"><h1 class="page-title"><span class="base">Shopping Cart</span></h1></div>
    <div class="cart-empty">
      <p class="cart-empty-title">You have no items in your shopping cart.</p>
      <p>Click <a href="/">here</a> to continue shopping.</p>
    </div>`;
  }
  const t = computeTotals();
  const rows = c.items
    .map(
      (i) => `<tr class="cart item" data-key="${esc(i.key)}">
      <td class="col item">
        <a href="${esc(i.url)}" title="${esc(i.name)}" class="product-item-photo"><img src="${esc(i.img)}" width="110" height="110" alt="${esc(i.name)}"></a>
        <div class="product-item-details">
          <strong class="product-item-name"><a href="${esc(i.url)}">${esc(i.name)}</a></strong>
          <div class="product-item-sku">SKU: ${esc(i.sku || '')}</div>
        </div>
      </td>
      <td class="col price" data-th="Price"><span class="price">${VND(i.price)}</span></td>
      <td class="col qty" data-th="Qty">
        <div class="field qty">
          <div class="control control-qty-cart">
            <div class="control-qty minus" data-act="minus"></div>
            <input type="number" class="input-text qty" value="${i.qty}" min="1" max="9999">
            <div class="control-qty plus" data-act="plus"></div>
          </div>
        </div>
      </td>
      <td class="col subtotal" data-th="Subtotal"><span class="price">${VND(i.price * i.qty)}</span></td>
      <td class="col actions"><a href="#" class="action action-delete" title="Remove item">×</a></td>
    </tr>`
    )
    .join('');

  return `<div class="page-title-wrapper"><h1 class="page-title"><span class="base">Shopping Cart</span></h1></div>
<div class="cart-container">
  <div class="cart-main">
    <table class="cart items data table" id="shopping-cart-table">
      <thead><tr><th class="col item">Item</th><th class="col price">Price</th><th class="col qty">Qty</th><th class="col subtotal">Subtotal</th><th class="col actions"></th></tr></thead>
      <tbody class="cart item">${rows}</tbody>
    </table>
    <div class="cart-actions">
      <a href="/" class="action continue"><span>Continue Shopping</span></a>
      <a href="/checkout" class="action primary checkout"><span>Proceed to Checkout</span></a>
    </div>
  </div>
  <aside class="cart-summary">
    <strong class="block-subtitle">Summary</strong>
    <div class="agm-sums">
      <div><span>Items</span><span>${t.items.reduce((a, i) => a + i.qty, 0)}</span></div>
      <div><span>Subtotal</span><span>${VND(t.sub)}</span></div>
      <div><span>Delivery</span><span>${t.fee ? VND(t.fee) : 'Free'}</span></div>
      <div class="grand"><span>Total</span><span>${VND(t.total)}</span></div>
    </div>
    <a href="/checkout" class="action primary checkout agm-wide-btn"><span>Proceed to Checkout</span></a>
  </aside>
</div>`;
}

export function initCart() {
  document.querySelectorAll('tr.cart.item').forEach((tr) => {
    const key = tr.getAttribute('data-key');
    const input = tr.querySelector('input.qty');
    const apply = (v) => {
      setQty(key, v);
      const c = cart();
      const it = c.items.find((i) => i.key === key);
      if (it) tr.querySelector('.col.subtotal .price').textContent = VND(it.price * it.qty);
      input.value = it ? it.qty : 1;
      const t = computeTotals();
      document.querySelectorAll('.cart-summary .grand span:last-child').forEach((el) => (el.textContent = VND(t.total)));
    };
    tr.querySelector('[data-act=minus]').addEventListener('click', () => apply((+input.value || 1) - 1));
    tr.querySelector('[data-act=plus]').addEventListener('click', () => apply((+input.value || 1) + 1));
    input.addEventListener('change', () => apply(+input.value || 1));
    tr.querySelector('.action-delete').addEventListener('click', (e) => {
      e.preventDefault();
      removeItem(key);
      location.reload();
    });
  });
}
