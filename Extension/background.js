// AdShield background.js
// 职责：网络层拦截广告请求（webRequest 阻塞式）+ 统计计数 + 站点白名单

const BLOCK_PATTERNS = [
  // ---------- 通用广告网络 ----------
  /ads?[-_.](serv|server|system|frame|click)/i,
  /[-_/]ads?[-_.]?v[0-9]/i,
  /doubleclick\.net/i,
  /googlesyndication\.com/i,
  /googleadservices\.com/i,
  /googletagmanager\.com/i,
  /pagead2?\.googles?yndication/i,
  /adnxs\.com/i,
  /criteo\.com/i,
  /taboola\.com/i,
  /outbrain\.com/i,
  /popads\.net/i,
  /popcash\.net/i,
  /propellerads/i,
  /adcolony/i,
  /unityads/ig,
  /applovin/i,
  /inmobi/i,
  /mopub/i,
  /chartboost/i,
  /vungle/i,
  /pubmatic\.com/i,
  /rubiconproject\.com/i,
  /openx\.net/i,
  /smartadserver/i,
  /yieldmo/i,
  /media\.net/i,
  /revcontent/i,
  /mgid\.com/i,
  /adcash/i,
  /zedo\.com/i,
  /adform\.net/i,
  /bidswitch\.net/i,
  /casalemedia\.com/i,
  /sharethrough\.com/i,
  /3lift\.com/i,
  // ---------- 追踪器 ----------
  /google-analytics\.com/i,
  /googletagservices\.com/i,
  /connect\.facebook\.net/i,
  /facebook\.com\/tr/i,
  /hotjar\.com/i,
  /clarity\.ms/i,
  /scorecardresearch\.com/i,
  /quantserve\.com/i,
  /moatads\.com/i,
  /doubleverify/i,
  /adsafeprotected/i,
  // ---------- 中文广告/统计 ----------
  /pos\.baidu\.com/i,
  /cpro\.baidu\.com/i,
  /hm\.baidu\.com/i,
  /union\.baidu\.com/i,
  /atanx2\.alipay/i,
  /g\.alicdn\.com\/mm\/?advert/i,
  /tanx\.com/i,
  /aliyun\.com\/ads/ig,
  /cnzz\.com/i,
  /umeng\.com/i,
  /aldwx/i,
  /gdt\.qq\.com/i,
  /beacon\.qq\.com/i,
  /diamond\.kgames/ig,
  /miaozhen\.com/i,
  /ipinyou\.com/i,
  /mediav\.com/i,
  /admaster\.com/i,
  /kuaiyaojia/i,
  /kanzhun.*?ad/ig
];

const POPUP_HOST_PATTERNS = [
  /popads/i, /popcash/i, /popunder/i, /adcash/i, /onclickads/i,
  /propellerads/i, /adsterra/i, /clickadu/i, /hilltopads/i
];

let blockedCount = 0;
let whitelist = [];

function isWhitelisted(url) {
  try {
    const host = new URL(url).hostname;
    return whitelist.some((d) => host === d || host.endsWith("." + d));
  } catch (e) {
    return false;
  }
}

// 白名单动态放行规则：给白名单域名加优先级更高的 allow 规则，
// 让“加入白名单”对 declarativeNetRequest 网络拦截也真正生效（修 bug）。
const WHITELIST_RULE_BASE = 900000;

function syncWhitelistRules() {
  const dnr = browser.declarativeNetRequest;
  if (!dnr || !dnr.updateDynamicRules || !dnr.getDynamicRules) return;
  try {
    const p = dnr.getDynamicRules();
    if (!p || !p.then) return;
    p.then((existing) => {
      const removeRuleIds = (existing || [])
        .map((r) => r.id)
        .filter((id) => id >= WHITELIST_RULE_BASE && id < WHITELIST_RULE_BASE + 1000);
      const addRules = whitelist
        .filter((h) => /^[a-z0-9.-]+$/i.test(h))
        .slice(0, 100)
        .map((host, i) => ({
          id: WHITELIST_RULE_BASE + i,
          priority: 2,
          action: { type: "allow" },
          condition: { requestDomains: [host] }
        }));
      return dnr.updateDynamicRules({ removeRuleIds, addRules });
    }).catch(() => { /* Safari 版本不支持动态规则时静默降级 */ });
  } catch (e) { /* ignore */ }
}

function loadState() {
  return new Promise((resolve) => {
    browser.storage.local.get(["whitelist"], (res) => {
      whitelist = res.whitelist || [];
      syncWhitelistRules();
      resolve();
    });
  });
}

browser.storage.local.get(["blockedCount"], (res) => {
  blockedCount = res.blockedCount || 0;
});
browser.storage.onChanged.addListener((changes) => {
  if (changes.whitelist) {
    whitelist = changes.whitelist.newValue || [];
    syncWhitelistRules();
  }
});
loadState();

// 网络层拦截说明：Safari（尤其 iOS/iPadOS）不支持阻塞式 webRequest，
// 真正的请求阻断由 manifest 里声明的 declarativeNetRequest 静态规则
// （blocker-rules.json）完成。这里只做可选的可观察统计，并做好特性检测，
// 在没有 webRequest API 的环境（iOS Safari）下静默跳过。
function setBadge(text) {
  try {
    if (browser.browserAction && browser.browserAction.setBadgeText) {
      browser.browserAction.setBadgeText({ text });
    }
  } catch (e) { /* iOS Safari 无桌面徽标，忽略 */ }
}

if (browser.webRequest && browser.webRequest.onBeforeRequest) {
  try {
    browser.webRequest.onBeforeRequest.addListener(
      (details) => {
        if (details.type === "main_frame") return;
        const url = details.url;
        if (isWhitelisted(url)) return;
        for (const p of BLOCK_PATTERNS) {
          if (p.test(url)) {
            blockedCount++;
            if (blockedCount % 50 === 0) {
              browser.storage.local.set({ blockedCount });
            }
            setBadge(String(Math.min(blockedCount, 999)));
            break;
          }
        }
      },
      { urls: ["<all_urls>"] }
    );
  } catch (e) { /* 不支持 blocking 监听时忽略 */ }
}

// 供 content.js / popup.js 通信
browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "isWhitelisted") {
    const host = msg.host || "";
    const hit = whitelist.some(
      (d) => host === d || host.endsWith("." + d)
    );
    sendResponse({ whitelisted: hit });
  } else if (msg.type === "getStats") {
    sendResponse({ blockedCount, whitelist });
  } else if (msg.type === "setWhitelist") {
    const host = msg.host;
    const idx = whitelist.indexOf(host);
    if (msg.whitelisted && idx < 0) whitelist.push(host);
    if (!msg.whitelisted && idx >= 0) whitelist.splice(idx, 1);
    browser.storage.local.set({ whitelist });
    syncWhitelistRules();
    sendResponse({ ok: true, whitelisted: msg.whitelisted });
  } else if (msg.type === "reportBlocked") {
    blockedCount += msg.count || 0;
    setBadge(String(Math.min(blockedCount, 999)));
    sendResponse({ ok: true });
  } else if (msg.type === "resetStats") {
    blockedCount = 0;
    browser.storage.local.set({ blockedCount });
    setBadge("");
    sendResponse({ ok: true });
  }
  return true;
});
