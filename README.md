# AdShield — Safari 广告弹窗拦截扩展（iPhone / iPad 通用）

基于 **Safari Web Extension** 标准开发，同一个扩展包同时运行在 iOS 和 iPadOS 的 Safari 上（iOS 15+ / iPadOS 15+，Web 扩展支持 iOS 15+，声明式拦截规则需要 iOS 16.4+）。

> ⚠️ 苹果的规定：iOS/iPadOS 上的 Safari 扩展**必须打包进一个 App** 才能安装，无法像桌面浏览器那样单独装 crx。没有 Mac 也能打包——走下方**方式 A（GitHub 云端构建）**；有 Mac 走方式 B。

---

## 项目结构

```
safari-adblock/
├── Extension/                ← 扩展本体（Xcode 会直接引用这个目录）
│   ├── manifest.json         扩展清单
│   ├── blocker-rules.json    声明式拦截规则（60+ 条，性能最好的一层）
│   ├── background.js         网络层拦截：广告域名请求直接取消 + 计数
│   ├── content.js            页面层清理：移除广告元素 / 关闭弹窗遮罩 / 拦 window.open
│   ├── popup.html / popup.js 设置面板：拦截统计、站点白名单开关
│   ├── SafariWebExtensionHandler.swift  原生消息桥接（Safari 必需）
│   └── icons/                五个尺寸的应用图标
├── App/                      ← 宿主 App（扩展必须装在 App 里）
├── Support/                  ← entitlements 权限声明
├── project.yml               ← Xcode 工程定义（云端构建时自动生成工程）
└── .github/workflows/build.yml  ← GitHub Actions 自动打包流程
```

## 三层拦截机制

1. **声明式规则**（blocker-rules.json）：在请求发出前直接拦截 DoubleClick、Google Ads、Taboola、Criteo、百度联盟、广点通、CNZZ 等国内外主流广告/追踪域名，并用 CSS 提前隐藏广告占位元素。
2. **网络层拦截**（background.js）：阻塞式 webRequest，按 80+ 条 URL 模式匹配兜底，实时计数到角标。
3. **页面层清理**（content.js）：
   - 删除广告 iframe / 容器 / `adsbygoogle` 等 DOM 元素；
   - 识别并移除全屏广告弹窗遮罩（fixed 定位 + 高 z-index + 广告特征）；
   - 劫持 `window.open`，拦下 popads / adsterra / propellerads 之类的弹窗广告域名；
   - MutationObserver 持续监听，应对懒加载广告和动态注入弹窗。

---

## 打包方式 A：没有 Mac —— GitHub Actions 云端自动打包（推荐给纯 Windows 用户）

利用 GitHub 免费的 macOS 云构建机替你完成 Xcode 打包，全程不需要本地 Mac。

**项目里已备好的文件**：`project.yml`（Xcode 工程定义）、`App/`（宿主 App）、`Extension/SafariWebExtensionHandler.swift`（原生桥接）、`.github/workflows/build.yml`（CI 流程）。

**操作步骤**：

1. 注册/登录 [github.com](https://github.com)，右上角 **New repository** 新建仓库（建议选 **Public**，构建次数无限免费）。
2. 在仓库页面把 `safari-adblock/` 文件夹里的**全部内容**上传到仓库根目录（网页端 `Add file > Upload files` 直接拖进去，注意保持 `.github/workflows/`、`App/`、`Extension/`、`Support/` 的目录结构）。
3. 进入仓库的 **Actions** 页签 → 左侧选 **Build AdShield ipa** → 右侧 **Run workflow** 手动触发（首次推送 main 分支也会自动触发）。
4. 等 5~8 分钟构建完成，进入本次运行详情页底部，下载 Artifact **AdShield-ipa**，得到未签名的 `AdShield-unsigned.ipa`。
5. 回到 Windows：下载 [Sideloadly](https://sideloadly.io) 或 [AltStore](https://altstore.io)（都有 Windows 版），手机数据线连电脑，用免费 Apple ID 登录，把 ipa 拖进去签名安装。
6. 手机上：**设置 > 通用 > VPN与设备管理** 信任你的开发者证书 → **设置 > Safari > 扩展 > AdShield** 开启并授权「所有网站」。

**注意事项**：
- 免费 Apple ID 签名 **7 天过期**，过期后 Safari 扩展会失效。用 AltStore 装的话，手机与电脑在同一 Wi-Fi 下会自动重签；Sideloadly 需要手动重跑一次。
- AltStore 2.0+ / Sideloadly 最新版会自动为 Safari 扩展注入 `com.apple.Safari.web-extension` 权限，无需手动处理。
- 构建产物 ipa 未签名（`CODE_SIGNING_ALLOWED=NO`），这是给 Sideloadly/AltStore 重签的标准形态，不要直接用别的工具安装。
- 想修改拦截规则：改 `Extension/blocker-rules.json` 或 `background.js` → push 到 GitHub → Actions 自动重打包 → 重新签名安装即可。

## 打包方式 B：有 Mac —— Xcode 本地打包

### 1. 准备
- 安装 **Xcode 15+**（App Store 免费）
- 一个免费 Apple ID 即可真机安装调试（证书 7 天过期，付费开发者账号 $99/年可长期使用 + 上架 App Store）

### 2. 创建宿主 App 并转换扩展
1. Xcode → **File > New > Project > iOS > App**，起名如 `AdShield`，语言 Swift，Interface 选 SwiftUI。
2. **File > New > Target > iOS > Safari Web Extension**，命名 `AdShield Extension`。
3. Xcode 会问"是否转换现有 Web Extension？" → 选择 **Convert to Safari Web Extension**，指向本项目的 `Extension/` 目录（把整个文件夹拷到 Mac 上再选）。
4. 转换完成后 Xcode 自动生成：
   - `SafariWebExtensionHandler.swift`（原生消息桥接，默认即可）
   - App 图标 Asset（可在 Assets.xcassets 里换自己的图）

### 3. 真机运行
1. iPhone/iPad 用数据线连 Mac，Xcode 顶部选你的设备。
2. 签名：Target > Signing & Capabilities > 选你的 Apple ID Team（两处 Target 都要签）。
3. 点 **▶ Run**。首次需在手机上：设置 > 通用 > VPN与设备管理 > 信任开发者证书。
4. 手机上打开 **设置 > Safari > 扩展 > AdShield** → 打开开关 → **权限设为"所有网站"**。
5. 打开 Safari 随便逛个带广告的网页，点地址栏的拼图/AA 图标能看到 AdShield 的统计面板。

### 4. （可选）长期使用 / 上架
- 付费开发者账号下 **Product > Archive > Distribute App**，可 TestFlight 分发或提审 App Store。

---

## 已知限制（说在前面）

- **拦截能力是通用规则集**，不是 AdGuard/AdGuard 级别的 10 万条规则引擎。遇到强对抗站点（如部分视频站）可能有漏网，规则都集中在 `blocker-rules.json` 和 `background.js` 的 `BLOCK_PATTERNS` 里，可以自己加条目。
- Safari iOS 不支持 MV3 Service Worker 之外的某些 Chrome 专有 API，本项目已按 Safari 兼容写法（MV2 + webRequestBlocking + declarativeNetRequest 双通道）实现。
- 想拦截**页面内嵌视频广告**（非独立广告请求）效果有限，这类需要视频级规则，属于额外工程。
