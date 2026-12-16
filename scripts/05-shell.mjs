/**
 * scripts/05-shell.mjs — 模板脚本 05：从抓取页面抽出 header/footer/home 外壳并清洗成片段
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { ROOT, RAW, SITE, readJson } from './lib/net.mjs';

const SRC = path.join(RAW, 'sample-home.html');
const OUTDIR = path.join(ROOT, 'src', 'shell');
fs.mkdirSync(OUTDIR, { recursive: true });

const imgMap = readJson(path.join(ROOT, '.cache', 'img-map.json'), {});
const cats = readJson(path.join(RAW, 'categories-flat.json'), []);

const productSlugs = new Set();
const catSlugs = new Set();
for (const c of cats) if (c.slug) catSlugs.add(c.slug);
const list = readJson(path.join(RAW, 'list.json'), []);
for (const p of list) productSlugs.add(p.slug);

function localizeUrl(raw) {
  if (!raw) return raw;
  let u = raw;
  if (u.startsWith(SITE)) u = u.slice(SITE.length) || '/';
  if (u.startsWith('/media/') || u.startsWith('/pub/')) {
    const mapped = imgMap[u] || imgMap[SITE + u];
    if (mapped) return mapped;
  }
  return u;
}

function cleanNode($, $root) {
  // 移除脚本
  $root.find('script').remove();
  // 移除 Magento 指令/绑定
  $root.find('*').each((_, el) => {
    const $el = $(el);
    $el.removeAttr('data-mage-init');
    $el.removeAttr('data-bind');
    $el.removeAttr('data-role');
    $el.removeAttr('data-action');
    $el.removeAttr('data-post');
    $el.removeAttr('data-container');
    $el.removeAttr('data-sam');
    $el.removeAttr('data-jsapi');
    $el.removeAttr('data-sapi');
    $el.removeAttr('data-link');
    $el.removeAttr('aria-hidden');
    $el.removeAttr('tabindex');
  });
  // 注释（含 ko 注释）
  $root.find('*').contents().each(function () {
    if (this.type === 'comment') $(this).remove();
  });
  return $root;
}

function fixLinks($, $root) {
  $root.find('a[href]').each((_, el) => {
    const $el = $(el);
    let href = $el.attr('href') || '';
    if (href.startsWith('javascript:')) return;
    const abs = new URL(href, SITE);
    let p = abs.pathname;
    // 商品/分类链接指向本地同名路由
    if (/\.html$/.test(p)) {
      const slug = p.replace(/^\//, '').replace(/\.html$/, '');
      if (productSlugs.has(slug) || catSlugs.has(slug)) {
        $el.attr('href', p);
        return;
      }
    }
    $el.attr('href', localizeUrl(abs.href));
  });
}

function fixImages($, $root) {
  $root.find('img').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || '';
    const dataSrc = $el.attr('data-src') || '';
    $el.removeAttr('data-src');
    $el.removeAttr('data-original');
    let target = dataSrc || src;
    if (!target || /lazyloading\/blank/.test(target)) target = dataSrc || src;
    if (!target) return;
    // 惰性图占位换成真实图
    if (/lazyloading\/blank/.test(target) && dataSrc) target = dataSrc;
    $el.attr('src', localizeUrl(target.startsWith('http') ? target : new URL(target, SITE).href));
    $el.removeClass('lazyload');
    $el.removeClass('lazyloaded');
    const finalSrc = $el.attr('src') || '';
    if (/lazyloading\/blank|blank\.png/i.test(finalSrc)) $el.remove();
  });
  // 背景图/内联 style 里的 url
  $root.find('[style*="url("]').each((_, el) => {
    const $el = $(el);
    const style = $el.attr('style');
    $el.attr('style', style.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => {
      const abs = new URL(u, SITE).href;
      return `url(${q}${localizeUrl(abs)}${q})`;
    }));
  });
}

function fixForms($, $root) {
  $root.find('form').each((_, el) => {
    const $el = $(el);
    const action = $el.attr('action') || '';
    if (!action) return;
    const abs = new URL(action, SITE);
    $el.attr('action', abs.pathname + abs.search);
  });
}

function serialize($, $root) {
  return $.html($root).replace(/\n\s*\n/g, '\n');
}

function main() {
  const html = fs.readFileSync(SRC, 'utf8');
  const $ = cheerio.load(html);

  // header 外壳
  const header = $('.header-container').first();
  const nav = $('nav.sm_megamenu_wrapper_horizontal_menu').first();
  const mobileNav = $('nav.navigation-mobile').first();
  const footer = $('footer.page-footer').first();
  const zalo = $('.zalochat').first();
  const cookie = $('.message.global.cookie').first();

  if (!header.length) throw new Error('未找到 .header-container');

  // 如果 nav 不在 header 内，拼进去
  if (nav.length && !$.contains(header[0], nav[0])) {
    header.find('.header-bottom').first().append(nav);
  }

  const HDR = (name, desc) => `<!-- ${name} — ${desc}（自动生成，勿手改；改 scripts/05-shell.mjs） -->\n`;

const parts = {
    'header.html': header,
    'footer.html': footer,
    'misc.html': $('<div>').append(zalo.clone(), cookie.clone()),
  };
  if (mobileNav.length && !$.contains(header[0], mobileNav[0])) {
    parts['mobile-nav.html'] = mobileNav;
  }

  for (const [name, node] of Object.entries(parts)) {
    if (!node || !node.length) continue;
    const $wrap = cheerio.load(`<div id="shell-root">${$.html(node)}</div>`);
    const $root = $wrap('#shell-root');
    cleanNode($wrap, $root);
    fixLinks($wrap, $root);
    fixForms($wrap, $root);
    fixImages($wrap, $root);
    const out = serialize($wrap, $root).replace(/^<div id="shell-root">|<\/div>$/g, '');
    fs.writeFileSync(path.join(OUTDIR, name), HDR(name, '原站外壳片段') + out);
    console.log(name, (out.length / 1024).toFixed(1), 'KB');
  }

  /* 首页正文：整体复用原站 .home-page-12 结构，保证 1:1 */
  const homeNode = $('.home-page-12').first();
  if (homeNode.length) {
    const $wrap = cheerio.load(`<div id="shell-root">${$.html(homeNode)}</div>`);
    const $root = $wrap('#shell-root');
    cleanNode($wrap, $root);
    fixLinks($wrap, $root);
    fixForms($wrap, $root);
    fixImages($wrap, $root);
    const out = serialize($wrap, $root).replace(/^<div id="shell-root">|<\/div>$/g, '');
    fs.writeFileSync(path.join(OUTDIR, 'home.html'), HDR('home.html', '原站首页正文片段') + out);
    console.log('home.html', (out.length / 1024).toFixed(1), 'KB');
  }
}

main();
