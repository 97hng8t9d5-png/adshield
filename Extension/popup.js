// popup.js —— 设置面板逻辑
const $ = (id) => document.getElementById(id);

let currentHost = "";
let whitelist = [];

function sendMessage(msg) {
  return new Promise((resolve) => {
    browser.runtime.sendMessage(msg, resolve);
  });
}

browser.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
  const tab = tabs[0];
  try {
    currentHost = new URL(tab.url).hostname;
  } catch (e) {
    currentHost = "";
  }
  $("siteName").textContent = currentHost || "未知站点";

  const stats = await sendMessage({ type: "getStats" });
  whitelist = stats.whitelist || [];
  $("blockedNum").textContent = String(stats.blockedCount || 0);
  $("siteToggle").checked = !whitelist.includes(currentHost);
});

$("applyBtn").addEventListener("click", async () => {
  if (!currentHost) return;
  const shouldBlock = $("siteToggle").checked;
  await sendMessage({
    type: "setWhitelist",
    host: currentHost,
    whitelisted: !shouldBlock
  });
  $("status").textContent = shouldBlock
    ? "✅ 已对当前站点启用拦截"
    : "⏸ 当前站点已加入白名单";
  setTimeout(() => ($("status").textContent = ""), 2000);
});

$("resetBtn").addEventListener("click", async () => {
  await sendMessage({ type: "resetStats" });
  $("blockedNum").textContent = "0";
});
