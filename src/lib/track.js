/**
 * src/lib/track.js — Facebook 标准事件封装（PageView/ViewContent/AddToCart/InitiateCheckout/Purchase）
 * 像素 ID 不在这里：由 index.html ← pixel.config.js 注入 → window.__FB_PIXEL_ID__
 */

export function fbTrack(event, payload, opts) {
  try {
    if (typeof window.fbq === 'function') window.fbq('track', event, payload || {}, opts || {});
  } catch (e) {}
}

export function pageView() {
  fbTrack('PageView');
}

export function pixelId() {
  return (typeof window !== 'undefined' && window.__FB_PIXEL_ID__) || '';
}
