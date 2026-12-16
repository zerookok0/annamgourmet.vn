/**
 * src/pages/category.js — 分类页/搜索结果：面包屑、工具栏（视图/排序/每页数）、侧边筛选（分类计数 + 价格区间）、分页
 */
import { esc, VNDList } from '../lib/fmt.js';
import { productGrid } from '../ui/card.js';

const PER_PAGE = 24;

const priceLabel = (n) => VNDList(n);

export function renderCategory({ cat, items, page, q }) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const cur = Math.min(Math.max(1, page || 1), pages);
  const slice = items.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);
  const title = q ? `Search results for: ${esc(q)}` : esc(cat ? cat.name : 'All Products');

  const crumbs = [`<li class="item home"><a href="/" title="Go to Home Page">Home</a></li>`]
    .concat((cat && cat.trail ? cat.trail.slice(0, -1) : []).map((t) => `<li class="item">${esc(t)}</li>`))
    .concat([`<li class="item">${title}</li>`])
    .join('');

  const pagerLinks = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - cur) <= 2) {
      pagerLinks.push(
        i === cur
          ? `<li class="item current"><strong class="page"><span class="label">You're currently reading page</span> <span>${i}</span></strong></li>`
          : `<li class="item"><a href="?p=${i}" class="page"><span class="label">Page</span> <span>${i}</span></a></li>`
      );
    } else if (pagerLinks[pagerLinks.length - 1] !== '<li class="item pages-item-gap">…</li>') {
      pagerLinks.push('<li class="item pages-item-gap">…</li>');
    }
  }
  if (cur < pages)
    pagerLinks.push(
      `<li class="item pages-item-next"><a class="action next" href="?p=${cur + 1}" title="Next"><span class="label">Page</span> <span>Next</span></a></li>`
    );

  return `<div class="hungvotan_breadcrumbs breadcrumbs"><div class="container"><ul class="items">${crumbs}</ul></div></div>
${q ? `<div class="page-title-wrapper"><h1 class="page-title"><span class="base">${title}</span></h1></div>` : ''}
<div class="toolbar toolbar-products toolbar-top">
  <div class="modes">
    <strong class="modes-label" id="modes-label">View as</strong>
    <strong title="Grid" class="modes-mode active mode-grid" data-value="grid"><span>Grid</span></strong>
    <a title="List" href="#" class="modes-mode mode-list" data-value="list"><span>List</span></a>
  </div>
  <div class="toolbar-sorter sorter">
    <label class="sorter-label" for="sorter">Sort By</label>
    <select id="sorter" class="sorter-options">
      <option value="position">Position</option>
      <option value="name">Product Name</option>
      <option value="price">Price</option>
    </select>
    <a title="Set Ascending Direction" href="#" class="action sorter-action sort-asc"><span>Set Ascending Direction</span></a>
  </div>
  <div class="field limiter">
    <label class="label" for="limiter"><span>Show</span></label>
    <div class="control"><select id="limiter" class="limiter-options"><option value="12">12</option><option value="24" selected>24</option><option value="36">36</option></select></div>
    <span class="limiter-text">per page</span>
  </div>
</div>
${productGrid(slice)}
<div class="toolbar toolbar-products toolbar-bottom">
  <p class="toolbar-amount" id="toolbar-amount">Items <span class="toolbar-number">${total ? (cur - 1) * PER_PAGE + 1 : 0}</span>-<span class="toolbar-number">${Math.min(cur * PER_PAGE, total)}</span> of <span class="toolbar-number">${total}</span></p>
  <div class="pages"><strong class="label pages-label" id="paging-label">Page</strong>
    <ul class="items pages-items" aria-labelledby="paging-label">${pagerLinks.join('')}</ul>
  </div>
</div>`;
}

/**
 * 侧边筛选：黑底标题 + 子分类（带数量）+ 价格区间
 * 原站只列当前分类的下一级；没有子级时列同级。
 */
export function renderSidebar(cats, activeSlug, flat = []) {
  const all = flat && flat.length ? flat : [];
  const self = all.find((c) => c.slug === activeSlug) || null;
  const parentSlug = activeSlug ? activeSlug.split('/').slice(0, -1).join('/') : '';
  let list = all.filter((c) => c.slug && c.slug.split('/').slice(0, -1).join('/') === (parentSlug || activeSlug));
  if (self) {
    const children = all.filter((c) => c.slug && c.slug.split('/').slice(0, -1).join('/') === self.slug);
    if (children.length) list = children;
  }
  if (!list.length) {
    list = (cats || []).filter((c) => c && c.slug).flatMap((c) => [c, ...(c.children || [])]);
  }
  const prices = all.map((c) => c.total || 0).filter(Boolean);
  const minP = 0;
  const maxP = 3000000;

  const item = (c) => `<li class="item">
    <a href="/${esc(c.slug)}.html"${c.slug === activeSlug ? ' class="active"' : ''}>
      <span class="agm-fc-name">${esc(c.name)}</span>${c.total ? `<span class="agm-fc-count">(${c.total})</span>` : ''}
    </a>
  </li>`;

  return `<div class="sidebar sidebar-main">
  <div class="block filter" id="layered-filter-block">
    <div class="block-title filter-title"><strong data-role="title">Filter Products By</strong></div>
    <div class="block-content filter-content">
      <div class="filter-options" id="narrow-by-list">
        <div class="filter-options-item active">
          <div class="filter-options-title">Category</div>
          <div class="filter-options-content"><ul class="items">${list.map(item).join('')}</ul></div>
        </div>
        <div class="filter-options-item active agm-price-filter">
          <div class="filter-options-title">Price</div>
          <div class="filter-options-content">
            <div class="agm-price-slider">
              <input type="range" min="${minP}" max="${maxP}" step="10000" value="${maxP}" id="agm-range">
              <div class="agm-price-inputs">
                <span class="agm-cur">₫</span><input type="number" id="agm-min" value="${minP}" aria-label="min">
                <span class="agm-sep">-</span>
                <span class="agm-cur">₫</span><input type="number" id="agm-max" value="${maxP}" aria-label="max">
              </div>
              <button type="button" class="action primary agm-price-apply"><span>Apply</span></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>`;
}

export function initCategory(items) {
  const sorter = document.getElementById('sorter');
  const grid = document.querySelector('.products.items.product-items');
  // 移动端：筛选入口
  const sidebar = document.querySelector('.columns .sidebar.sidebar-main');
  if (sidebar && !document.querySelector('.agm-filter-bar')) {
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'agm-filter-bar';
    bar.textContent = 'Filter Products By';
    bar.addEventListener('click', () => sidebar.classList.toggle('is-open'));
    const main = document.querySelector('.agm-cat-main');
    if (main) main.insertBefore(bar, main.firstChild);
  }
  if (sorter && grid) {
    sorter.addEventListener('change', () => {
      const lis = [...grid.children];
      const v = sorter.value;
      lis.sort((a, b) => {
        const na = a.querySelector('.product-item-link').textContent.trim();
        const nb = b.querySelector('.product-item-link').textContent.trim();
        const pa = parseInt((a.querySelector('.price') || {}).textContent.replace(/\D/g, ''), 10) || 0;
        const pb = parseInt((b.querySelector('.price') || {}).textContent.replace(/\D/g, ''), 10) || 0;
        if (v === 'name') return na.localeCompare(nb);
        if (v === 'price') return pa - pb;
        return 0;
      });
      lis.forEach((l) => grid.appendChild(l));
    });
  }
  document.querySelectorAll('.filter-options-title').forEach((t) =>
    t.addEventListener('click', () => t.parentElement.classList.toggle('active'))
  );
  // 价格滑块：拖动时同步输入框
  const range = document.getElementById('agm-range');
  const maxInput = document.getElementById('agm-max');
  if (range && maxInput) {
    range.addEventListener('input', () => (maxInput.value = range.value));
    maxInput.addEventListener('input', () => (range.value = maxInput.value));
  }
  // 视图切换（网格/列表）
  document.querySelectorAll('.modes-mode').forEach((m) =>
    m.addEventListener('click', (e) => {
      e.preventDefault();
      const list = m.getAttribute('data-value') === 'list';
      document.querySelector('.products.list.items.product-items')?.classList.toggle('agm-view-list', list);
      document.querySelectorAll('.modes-mode').forEach((x) => x.classList.remove('active'));
      m.classList.add('active');
    })
  );
}
