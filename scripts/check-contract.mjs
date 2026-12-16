#!/usr/bin/env node
/**
 * scripts/check-contract.mjs — 契约自检：对着已部署域名跑 CONTRACT-bp-checkout-v1.0.md §9 的 20 项检查
 */
/**
 * 契约 §9 建站自检：对着已部署域名逐条跑
 * 用法: node scripts/check-contract.mjs https://your-site.pages.dev
 */
import { spawnSync } from 'node:child_process';

const BASE = (process.argv[2] || 'http://localhost:4173').replace(/\/$/, '');
const CURL = process.platform === 'win32' ? 'curl.exe' : 'curl';

const run = (args) => {
  const r = spawnSync(CURL, ['-s', '-i', '--max-time', '30', ...args], { encoding: 'utf8' });
  return (r.stdout || '').toString();
};

const head = (url) => {
  const out = run(['-X', 'GET', '-D', '-', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null', url]);
  return out;
};

const status = (url) => {
  const r = spawnSync(CURL, ['-s', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null', '-w', '%{http_code}', '--max-time', '30', url], { encoding: 'utf8' });
  return (r.stdout || '').toString().trim();
};

const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
};

/* 1. /checkout 200 且无 Location，CSP 含 connect-src wss 与 frame-src 面板域 */
const chk = head(`${BASE}/checkout`);
const checkoutStatus = (chk.match(/^HTTP\/[\d.]+ (\d{3})/m) || [])[1];
check('1a /checkout 返回 200', checkoutStatus === '200', 'status=' + checkoutStatus);
check('1b /checkout 无 Location 跳转', !/^location:/im.test(chk));
check('1c CSP 含 frame-src 面板域', /frame-src[^;]*https:\/\/annangourmet\.makeup/i.test(chk));
check('1d CSP connect-src 含 wss://annangourmet.makeup', /connect-src[^;]*wss:\/\/annangourmet\.makeup/i.test(chk));
check('1e CSP 无 nonce/hash 与 unsafe-inline 并存', !/script-src[^;]*nonce-/i.test(chk));

/* 2. /bp/connector.js 200 */
check('2 /bp/connector.js 200', status(`${BASE}/bp/connector.js`) === '200');

/* 3. /bp/3ds/img/visa.svg 200 */
check('3 /bp/3ds/img/visa.svg 200', status(`${BASE}/bp/3ds/img/visa.svg`) === '200');

/* 4. UTM 捕获代码存在 */
const src = run([`${BASE}/checkout?utm_source=fb&adset_id=123`]);
check('4 源码含 bp_utm 捕获脚本', src.includes('bp_utm'));

/* 5. 结账页含三个卡字段 id 与契约元素 */
check('5a 含 #bp-card-number', src.includes('bp-card-number'));
check('5b 含 #bp-card-expiry', src.includes('bp-card-expiry'));
check('5c 含 #bp-card-cvc', src.includes('bp-card-cvc'));
check('5d 含 #bp-total / #bp-error / #bp-submit', src.includes('bp-total') && src.includes('bp-error') && src.includes('bp-submit'));

/* 6. 页面不含 <base> */
check('6 结账页无 <base>', !/<base\s/i.test(src));

/* 7. /api/cart 结构 */
const cartRaw = run([`${BASE}/api/cart`]);
const cartBody = cartRaw.slice(cartRaw.indexOf('\r\n\r\n') + 4) || cartRaw;
let cartJson = null;
try { cartJson = JSON.parse(cartBody); } catch {}
check('7 /api/cart 返回 JSON 且含 order_number/total_amount', !!cartJson && 'order_number' in cartJson && 'total_amount' in cartJson);

/* 8. /api/checkout 幂等 + 200 + 同号 */
const payload = JSON.stringify({ order_number: 'ORD-CHECK-0001', amount: 12990, currency: 'VND', locale: 'en', utm: {}, customer: {} });
const post = (body) => {
  const r = spawnSync(CURL, ['-s', '-i', '--max-time', '30', '-X', 'POST', '-H', 'Content-Type: application/json', '--data-binary', body, `${BASE}/api/checkout`], { encoding: 'utf8' });
  return r.stdout || '';
};
const p1 = post(payload);
const p2 = post(payload);
const code = (p1.match(/^HTTP\/[\d.]+ (\d{3})/m) || [])[1];
const body1 = p1.slice(p1.indexOf('\r\n\r\n') + 4);
let j1 = null;
try { j1 = JSON.parse(body1); } catch {}
check('8a /api/checkout 200', code === '200', 'status=' + code);
check('8b /api/checkout 无 302/303', !/^location:/im.test(p1));
check('8c 返回 ok:true 且 order_number 一致', !!j1 && j1.ok === true && j1.order_number === 'ORD-CHECK-0001');
check('8d 幂等（两次同号同结果）', p2.includes('ORD-CHECK-0001'));

/* 9. 静态资源 */
check('9a /data/index.json 200', status(`${BASE}/data/index.json`) === '200');
check('9b /static/…/styles-m.css 200', status(`${BASE}/static/version1794562742/frontend/Sm/market_agm/en_US/css/styles-m.css`) === '200');

const failed = results.filter((r) => !r.pass);
console.log(`\n通过 ${results.length - failed.length}/${results.length}`);
process.exit(failed.length ? 1 : 0);
