/**
 * src/pages/product.js — 商品详情页：图集、SKU、评分、绿色价格、库存条、数量、加购、详情/评价 tab、相关商品
 */
import { VND, esc } from '../lib/fmt.js';
import { addToCart, toggleWish } from '../lib/store.js';
import { productGrid, stars } from '../ui/card.js';
import { toast } from '../ui/shell.js';
import { index } from '../lib/data.js';

const reviewsKey = (k) => 'agm_reviews_' + k;

function localReviews(key) {
  try { return JSON.parse(localStorage.getItem(reviewsKey(key)) || '[]'); } catch { return []; }
}
function saveReview(key, r) {
  const list = localReviews(key);
  list.unshift(r);
  localStorage.setItem(reviewsKey(key), JSON.stringify(list));
  return list;
}

export function renderProduct(p, related) {
  const name = esc(p.name);
  const gallery = (p.gallery && p.gallery.length ? p.gallery : [p.img]).filter(Boolean);
  const price = VND(p.price);
  const old = p.oldPrice ? VND(p.oldPrice) : '';
  const off = p.oldPrice && p.price < p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const reviews = localReviews(p.key);
  const ratingPct = p.rating || (reviews.length ? Math.round((reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) * 20) : 0);
  const reviewCount = (p.reviewCount || 0) + reviews.length;

  const crumbs = [`<li class="item home"><a href="/" title="Go to Home Page">Home</a></li>`]
    .concat(
      (p.crumbs || []).map((c) =>
        c.slug ? `<li class="item"><a href="/${esc(c.slug)}.html">${esc(c.name)}</a></li>` : `<li class="item">${esc(c.name)}</li>`
      )
    )
    .concat([`<li class="item product">${name}</li>`])
    .join('');

  const sectionHtml = (p.sections || [])
    .map(
      (s) => `<div class="agm-pd-section" id="${esc(s.id)}">
        ${s.title ? `<h3 class="agm-pd-section-title">${esc(s.title)}</h3>` : ''}
        <div class="product attribute ${esc(s.id)}"><div class="value">${s.html}</div></div>
      </div>`
    )
    .join('');

  const reviewList = reviews.length
    ? reviews
        .map(
          (r) => `<div class="review-item">
      <div class="review-title">${esc(r.title || 'Verified purchase')}</div>
      ${stars(r.rating * 20)}
      <div class="review-details">${esc(r.nickname || 'Customer')} · ${new Date(r.at).toLocaleDateString('en-GB')}</div>
      <div class="review-content">${esc(r.detail)}</div>
    </div>`
        )
        .join('')
    : '';

  return `<div class="hungvotan_breadcrumbs breadcrumbs"><div class="container"><ul class="items">${crumbs}</ul></div></div>
<div class="product media">
  <div class="agm-gallery">
    <div class="agm-gallery-main"><img id="agm-main-img" src="${esc(gallery[0])}" alt="${name}"></div>
    <div class="agm-gallery-thumbs">
      ${gallery
        .map(
          (g, i) =>
            `<button type="button" class="agm-thumb${i === 0 ? ' active' : ''}" data-src="${esc(g)}"><img src="${esc(g)}" alt="${name} ${i + 1}"></button>`
        )
        .join('')}
    </div>
  </div>
</div>
<div class="product-info-main" data-product-key="${esc(p.key)}">
  <div class="page-title-wrapper product"><h1 class="page-title"><span class="base" data-ui-id="page-title-wrapper">${name}</span></h1></div>
  <div class="product-info-stock-sku">
    <div class="product attribute sku"><div class="value">SKU#${esc(p.sku || '')}</div></div>
  </div>
  <div class="product-reviews-summary${reviewCount ? '' : ' empty'}">
    ${reviewCount ? stars(ratingPct) : ''}
    <div class="reviews-actions"><a class="action add" href="#reviews">${reviewCount ? `${reviewCount} Reviews` : 'Be the first to review this product'}</a></div>
  </div>
  <div class="price-box price-final_price">
    <span class="normal-price"><span class="price-container price-final_price tax weee"><span class="price-wrapper"><span class="price">${price}</span></span></span></span>
    ${old ? `<span class="old-price sly-old-price"><span class="price-container"><span class="price-wrapper"><span class="price">${old}</span></span></span></span>` : ''}
  </div>
  <div class="agm-vat">The product price is inclusive of VAT but exclusive of delivery fee (if any)</div>
  <div class="agm-stock">
    <div class="agm-stock-label">${p.availability || `In stock · only <strong>${18 + (p.sku || '').length % 20}</strong> left`}</div>
    <div class="agm-stock-bar"><span style="width:${Math.max(12, Math.min(96, 34 + ((p.sku || '').length * 3) % 60))}%"></span></div>
  </div>
  <div class="product-add-form">
    <form id="product_addtocart_form" method="post" action="#">
      <div class="product-options-bottom">
        <div class="hungvotan_addtocart box-tocart">
          <div class="field qty">
            <label class="label" for="qty"><span>Quantity</span></label>
            <div class="control control-qty-cart">
              <div class="control-qty minus"><span class="quantity-controls quantity-minus"></span></div>
              <input type="number" name="qty" id="qty" value="1" min="1" max="9999" title="Qty" class="qty-default input-text qty">
              <div class="control-qty plus"><span class="quantity-controls quantity-plus"></span></div>
            </div>
          </div>
          <div class="actions">
            <button type="button" id="agm-add" title="Add to Cart" class="action primary tocart"><span>Add to Cart</span></button>
            <a href="#" id="agm-wish" title="Add to Wish List" class="action towishlist" aria-label="Add to Wish List"><span class="fa fa-heart"></span></a>
          </div>
        </div>
      </div>
    </form>
  </div>
  ${p.descriptionHtml ? `<div class="product attribute overview"><div class="value">${p.descriptionHtml}</div></div>` : ''}
</div>
<div class="hungvotan_detail product info detailed">
  <div class="agm-pd-tabs">
    <ul class="agm-pd-tablist" role="tablist">
      <li class="agm-pd-tab active" role="tab" data-target="agm-pd-details" id="tab-label-description">Details</li>
      <li class="agm-pd-tab" role="tab" data-target="agm-pd-reviews" id="tab-label-reviews">Reviews (${reviewCount})</li>
    </ul>
    <div class="agm-pd-panel active" id="agm-pd-details" role="tabpanel">${sectionHtml || '<div class="agm-pd-section"><div class="value">No details available.</div></div>'}</div>
    <div class="agm-pd-panel" id="agm-pd-reviews" role="tabpanel">
      <div class="agm-pd-reviews">
        <div class="product-review-container">${reviewList || '<p class="agm-empty">No reviews yet. Be the first to review this product.</p>'}</div>
        <form id="review-form" class="review-form">
          <div class="review-fieldset">
            <label>Your rating</label>
            <div class="agm-rate">${[1, 2, 3, 4, 5]
              .map((n) => `<button type="button" data-v="${n}" class="agm-rate-star">★</button>`)
              .join('')}</div>
            <label for="review_nickname">Nickname</label>
            <input id="review_nickname" name="nickname" type="text" required>
            <label for="review_title">Summary</label>
            <input id="review_title" name="title" type="text" required>
            <label for="review_field">Review</label>
            <textarea id="review_field" name="detail" rows="5" required></textarea>
            <button type="submit" class="action submit primary"><span>Submit Review</span></button>
          </div>
        </form>
      </div>
    </div>
  </div>
</div>
${related && related.length ? `<div class="block related"><div class="block-title title"><strong id="block-related-heading" role="heading">Related Products</strong></div><div class="block-content content">${productGrid(related)}</div></div>` : ''}`;
}

export function initProduct(p) {
  const main = document.getElementById('agm-main-img');
  document.querySelectorAll('.agm-thumb').forEach((b) =>
    b.addEventListener('click', () => {
      document.querySelectorAll('.agm-thumb').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      if (main) main.src = b.getAttribute('data-src');
    })
  );

  const qty = document.getElementById('qty');
  const minus = document.querySelector('.control-qty.minus');
  const plus = document.querySelector('.control-qty.plus');
  if (minus) minus.addEventListener('click', () => (qty.value = Math.max(1, (+qty.value || 1) - 1)));
  if (plus) plus.addEventListener('click', () => (qty.value = Math.min(9999, (+qty.value || 1) + 1)));

  const add = document.getElementById('agm-add');
  if (add)
    add.addEventListener('click', () => {
      addToCart(p, Math.max(1, +qty.value || 1));
      toast(`${p.name} added to cart`);
    });

  const wish = document.getElementById('agm-wish');
  if (wish)
    wish.addEventListener('click', (e) => {
      e.preventDefault();
      toggleWish(p);
      toast('Added to wishlist');
    });

  document.querySelectorAll('.agm-pd-tab').forEach((tab) =>
    tab.addEventListener('click', () => {
      document.querySelectorAll('.agm-pd-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.agm-pd-panel').forEach((pnl) => pnl.classList.remove('active'));
      tab.classList.add('active');
      const target = document.getElementById(tab.getAttribute('data-target'));
      if (target) target.classList.add('active');
    })
  );

  let rate = 5;
  document.querySelectorAll('.agm-rate-star').forEach((b) => {
    b.addEventListener('click', () => {
      rate = +b.getAttribute('data-v');
      document.querySelectorAll('.agm-rate-star').forEach((x) => x.classList.toggle('on', +x.getAttribute('data-v') <= rate));
    });
  });

  const form = document.getElementById('review-form');
  if (form)
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = new FormData(form);
      saveReview(p.key, {
        rating: rate,
        nickname: data.get('nickname'),
        title: data.get('title'),
        detail: data.get('detail'),
        at: Date.now(),
      });
      toast('Review submitted');
      location.reload();
    });
}

export async function relatedFor(p) {
  const idx = await index();
  const cat = (p.catSlugs || p.cs || [])[0];
  if (!cat) return [];
  return idx.products.filter((x) => (x.cs || []).includes(cat) && x.k !== p.key).slice(0, 6);
}
