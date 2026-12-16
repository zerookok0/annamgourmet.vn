/**
 * src/lib/fmt.js — 格式化工具：VND 金额（详情页用点、列表页用逗号，照原站两套写法）、HTML 转义、去声调
 */
export const VND = (n) => {
  const v = Math.round(Number(n) || 0);
  return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '₫';
};

/* 原站列表页用的是逗号千分位（29,000₫），详情页用点（159.200₫）——两处都照原样 */
export const VNDList = (n) => {
  const v = Math.round(Number(n) || 0);
  return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '₫';
};

export const VND_NUM = (n) => (Math.round(Number(n) || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const rootPath = (p) => {
  try { return new URL(p, location.origin).pathname + new URL(p, location.origin).search; } catch { return p; }
};

export const stripAccent = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
