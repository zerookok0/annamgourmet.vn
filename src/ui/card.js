/**
 * src/ui/card.js — 商品卡（列表/首页通用），class 与原站一致；价格用逗号千分位
 */
import { VNDList, esc } from '../lib/fmt.js';

/**
 * 商品卡：DOM 结构与 class 完全对齐原站列表项（Sm/market_agm 主题）
 * 价格用逗号千分位（原站列表页样式）
 */
export function productCard(p) {
  const name = esc(p.n || p.name);
  const key = p.k || p.key;
  const url = p.k || p.url;
  const img = p.i || p.img || '';
  const cat = esc((p.c && p.c.length ? p.c[p.c.length - 1] : p.catLabel) || '');
  const price = VNDList(p.p || p.price);
  const old = p.o || p.oldPrice;
  const oldHtml = old
    ? `<span class="old-price sly-old-price"><span class="price-container price-final_price tax weee"><span class="price-wrapper"><span class="price">${VNDList(old)}</span></span></span></span>`
    : '';
  const lb = (p.l || p.labels || []).map((t) => `<span class="label-product label-sale">${esc(t)}</span>`).join('');
  return `<li class="item product product-item" data-product-key="${esc(key)}">
  <div class="product-item-info" data-container="product-grid">
    <div class="image-grid">
      <a href="${esc(url)}" class="product photo product-item-photo" tabindex="-1">
        <span class="product-image-container"><span class="product-image-wrapper">
          <img class="product-image-photo" src="${esc(img)}" loading="lazy" width="267" height="267" alt="${name}">
        </span></span>
      </a>
      ${lb}
    </div>
    <div class="product details product-item-details">
      <div class="categories">${cat}</div>
      <strong class="product name product-item-name"><a class="product-item-link" href="${esc(url)}" title="${name}">${name}</a></strong>
      <div class="price-box price-final_price">
        <span class="normal-price"><span class="price-container price-final_price tax weee"><span class="price-wrapper"><span class="price">${price}</span></span></span></span>
        ${oldHtml}
      </div>
      <div class="d-none productsku">${esc(p.s || p.sku || '')}</div>
      <div class="product-item-inner hungvotan1">
        <div class="product actions product-item-actions">
          <div class="actions-primary">
            <form data-role="tocart-form" method="post" action="#">
              <button type="submit" title="Add to Cart" class="action tocart primary"><span>Add to Cart</span></button>
            </form>
          </div>
          <div class="actions-secondary">
            <a href="#" class="action towishlist" title="Add to Wish List" aria-label="Add to Wish List"><span class="fa fa-heart"></span></a>
          </div>
        </div>
      </div>
    </div>
  </div>
</li>`;
}

export function productGrid(items) {
  return `<ol class="products list items product-items">${items.map(productCard).join('')}</ol>`;
}

export function stars(rating) {
  const pct = Math.max(0, Math.min(100, Number(rating) || 0));
  return `<div class="rating-summary"><div class="rating-result" title="${pct}%">
    <span style="width:${pct}%"><span>${pct}%</span></span></div></div>`;
}
