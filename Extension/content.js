// AdShield content.js
// 职责：页面层清理 —— 移除广告元素、关闭广告弹窗遮罩、阻止 window.open 弹窗

(() => {
  if (window.__adshieldInjected) return;
  window.__adshieldInjected = true;

  let blockedLocal = 0;

  const AD_SELECTORS = [
    // 常见广告容器 id/class
    '[id*="google_ads"]', '[id*="google-ad"]', '[id^="ad-"]', '[id^="ads-"]',
    '[id$="-ad"]', '[id$="_ads"]', '[id*="advert"]', '[id*="banner_ad"]',
    '[class*="ad-container"]', '[class*="ad-wrapper"]', '[class*="ad-banner"]',
    '[class*="ad-box"]', '[class*="ad-slot"]', '[class*="advert-"]',
    '[class*="advertisement"]', '[class*="sponsored-"]', '[class*="promoted-"]',
    '[class*="popunder"]', '[class*="popup-ad"]', '[class*="ad-popup"]',
    'ins.adsbygoogle', 'iframe[src*="doubleclick"]',
    'iframe[src*="googlesyndication"]', 'iframe[src*="taboola"]',
    'iframe[src*="outbrain"]', 'iframe[src*="adnxs"]',
    'iframe[src*="popads"]', 'iframe[src*="criteo"]',
    'iframe[width="300"][height="250"]', 'iframe[width="728"][height="90"]',
    'iframe[width="336"][height="280"]', 'iframe[width="320"][height="50"]',
    // 常见国内广告
    '.baidu-ad', '[class*="BAIDU_CLB"]', '[id*="u"] [id*="_ad"]',
    '[class*="gg-"]', '[id^="gg_"]'
  ];

  const OVERLAY_SELECTORS = [
    // 广告弹窗遮罩（含关闭按钮或高 z-index 全屏层）
    '[class*="popup-overlay"]', '[class*="modal-overlay"][class*="ad"]',
    '[class*="interstitial"]', '[class*="overlay-ad"]',
    '[id*="interstitial"]', '[class*="ad-modal"]', '[id*="ad-modal"]',
    '[class*="popup"][class*="advert"]'
  ];

  function isWhitelisted() {
    return document.documentElement
      ? document.documentElement.dataset.adshieldWhitelist === "1"
      : false;
  }

  function removeEl(el) {
    if (!el || el.dataset.__adshieldRemoved) return;
    el.dataset.__adshieldRemoved = "1";
    el.remove();
    blockedLocal++;
  }

  function cleanAds(root) {
    if (isWhitelisted()) return;
    // 1. 明确的广告元素
    for (const sel of AD_SELECTORS) {
      try {
        root.querySelectorAll(sel).forEach(removeEl);
      } catch (e) { /* 无效选择器忽略 */ }
    }
    // 2. 广告弹窗遮罩
    for (const sel of OVERLAY_SELECTORS) {
      try {
        root.querySelectorAll(sel).forEach((el) => {
          const style = getComputedStyle(el);
          const zIndex = parseInt(style.zIndex, 10);
          const isTopLayer = zIndex >= 100 || style.position === "fixed";
          if (isTopLayer && isVisibleOverlay(el)) removeEl(el);
        });
      } catch (e) {}
    }
    // 3. 高 z-index 全屏广告遮罩启发式：
    //    fixed + 占满屏幕 + 含 img/a/iframe 广告特征 + 可关闭
    try {
      document.querySelectorAll("div").forEach((el) => {
        const style = getComputedStyle(el);
        if (style.position !== "fixed") return;
        const r = el.getBoundingClientRect();
        const coversScreen =
          r.width >= innerWidth * 0.85 && r.height >= innerHeight * 0.6;
        if (!coversScreen) return;
        const looksLikeAd =
          /ad|advert|sponsor|推广|广告|弹窗/i.test(el.className + " " + el.id);
        if (looksLikeAd && isVisibleOverlay(el)) removeEl(el);
      });
    } catch (e) {}
  }

  function isVisibleOverlay(el) {
    const style = getComputedStyle(el);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      parseFloat(style.opacity) !== 0
    );
  }

  const POPUP_PATTERNS = [
    /popads|popcash|popunder|adcash|onclickads|propellerads|adsterra|clickadu|hilltopads/i
  ];

  // 拦截 window.open 弹窗广告
  const nativeOpen = window.open;
  window.open = function (url, ...rest) {
    const u = String(url || "");
    if (POPUP_PATTERNS.some((p) => p.test(u))) {
      blockedLocal++;
      try {
        reportBlocked();
      } catch (e) {}
      return null;
    }
    return nativeOpen.call(window, url, ...rest);
  };

  function reportBlocked() {
    if (blockedLocal > 0) {
      browser.runtime.sendMessage({
        type: "reportBlocked",
        count: blockedLocal
      });
      blockedLocal = 0;
    }
  }

  // 白名单检查（由 background 决定）
  try {
    browser.runtime.sendMessage({ type: "isWhitelisted", host: location.hostname }, (res) => {
      if (res && res.whitelisted) {
        document.documentElement.dataset.adshieldWhitelist = "1";
      }
    });
  } catch (e) {}

  // document_start 阶段：注入隐藏样式，广告渲染前就隐藏（避免闪烁）
  const css = document.createElement("style");
  css.textContent =
    AD_SELECTORS.join(",") +
    " { display: none !important; visibility: hidden !important; }";
  try {
    (document.head || document.documentElement).appendChild(css);
  } catch (e) {}

  // DOM 变化时持续清理（懒加载广告、动态弹窗）
  const observer = new MutationObserver(() => cleanAds(document));
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener("DOMContentLoaded", () => {
    cleanAds(document);
    // 定时兜底清理（部分广告延迟注入且不触发 MutationObserver 时）
    setInterval(() => {
      cleanAds(document);
      reportBlocked();
    }, 3000);
  });
})();
