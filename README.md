# Annam Gourmet · 越南安南站（1:1 复刻 + `/bp` 结账接管）

目标站：https://shop.annam-gourmet.com （Magento 2 / Sm `market_agm` 主题，Cloudflare + Varnish）
本站：纯静态 + Cloudflare Pages Functions，全量商品数据与原站 CSS/图片全部本地化。

---

## ★ 只需要改一个文件：`pixel.config.js`

```js
// pixel.config.js（仓库根目录）
export const FB_PIXEL_ID = '__FB_PIXEL_ID__';   // ← 把引号里的换成你的像素 ID
```

改完保存 → 重新部署，**其它任何文件都不用动**。

| 常见操作 | 改哪个文件 | 说明 |
|---|---|---|
| **换 Facebook 像素 ID** | `pixel.config.js` | **唯一需要改的地方**。构建时自动注入 `index.html` 的 `<head>` |
| 换退换货/隐私等条款文案 | `public/data/cms.json` | 20 个条款页的 HTML |
| 换商品/价格 | `public/data/index.json`（列表）+ `public/data/d/00~23.json`（详情） | 或重跑抓取脚本，见文末 |
| 换结账页字段/门店 | `src/shell/checkout-template.html` | 静态骨架，构建时注入 `index.html` |
| 换站点补充样式 | `src/styles/app.css` | 原站主题 CSS 之外的部分 |
| 换 `__BP_CART__` / 订单接口 | `functions/api/cart.js`、`functions/api/checkout.js` | 契约见 `建站结账页契约.md` |

> `index.html` 里那行 `var FB_PIXEL_ID = "__FB_PIXEL_ID__";` 是**占位符**，构建时被 `vite.config.mjs` 的
> `pixelInject()` 插件用 `pixel.config.js` 的值替换。**不要改 `index.html` 里的那行**（改了也会被覆盖）。

---

## 文件清单（每个文件开头都有标头说明）

```
越南安南/
├─ pixel.config.js            ★ 像素 ID（唯一需要改的文件）
├─ index.html                 入口外壳：UTM 捕获 → __BP_CART__ 骨架 → /bp/connector.css|js
├─ vite.config.mjs            构建配置 + 4 个插件（preview 模拟 Functions/CSP、结账模板注入、像素注入、产物统计）
├─ package.json               build = vite build
├─ CONTRACT-bp-checkout-v1.0.md   契约 v1.0 原文（修改前必读）
├─ bp-card-only-20261205.zip      /bp 原始安装包（已解压到 public/bp/）
│
├─ functions/api/
│   ├─ cart.js                GET  /api/cart        （__BP_CART__ 兜底，结构一致）
│   └─ checkout.js            POST /api/checkout    （永远 200+JSON、同号幂等、不 302、无验证码）
│
├─ public/
│   ├─ bp/                    /bp/ 面板接管（config.json 未改：panel_host=wss://annangourmet.makeup）
│   ├─ _headers               CSP（frame-src 含 https://annangourmet.makeup）+ 缓存策略
│   ├─ _redirects             SPA 路由回退（/*.html、/checkout、/order/*、/customer/* …）
│   ├─ _routes.json           只让 /api/* 走 Functions
│   ├─ data/
│   │   ├─ index.json         4,874 商品精简索引（列表/搜索用）
│   │   ├─ d/00~23.json       商品详情分片（图集/成分/描述）
│   │   └─ cms.json           20 个条款类页面内容
│   ├─ media/i/               9,181 张商品图（webp）
│   └─ static/version…/       原站主题 CSS / 字体 / 图标（路径与原站一致）
│
├─ src/
│   ├─ main.js                路由
│   ├─ lib/{fmt,store,data,track}.js   格式化 / 本地状态 / 数据访问 / FB 事件
│   ├─ pages/{home,product,category,cart,checkout,auth}.js
│   ├─ ui/{shell,card}.js     站点外壳 / 商品卡
│   ├─ shell/                 原站 header/footer/home 片段（05-shell.mjs 生成）+ 结账模板
│   └─ styles/app.css         补充样式（含 1440/1024/768/390 断点）
│
└─ scripts/
    ├─ 01-crawl-list.mjs      分类树 + 全量列表
    ├─ 02-crawl-products.mjs  4,874 个详情页
    ├─ 03-css.mjs             主题 CSS 本地化
    ├─ 04-images.mjs          图片下载 + webp 压缩
    ├─ 05-shell.mjs           外壳片段抽取
    ├─ 06-data.mjs            装配 data/index.json + 分片 + cms.json
    ├─ 07-static-assets.mjs   补齐 logo/图标
    └─ check-contract.mjs     契约 §9 自检（对着已部署域名跑）
```

---

## 常见坑（已踩过，别再踩）

1. **`_redirects` 的 rewrite 目标必须写 `/`，不能写 `/index.html`**
   Cloudflare Pages 会把 `/index.html` 规范化成 `/` 并返回 **308**，结果所有
   `.html` 商品/分类页、`/checkout`、条款页全部被 308 踢回首页（现象：只有首页能开）。
   正确写法：`/*.html    /    200`。
2. **仓库别太大**：9.4k 文件 / 154MB 的 clone 要 1–3 分钟；超过 10 分钟基本是队列问题，
   可以改用 `npx wrangler pages deploy dist --project-name=xxx` 直接上传 `dist`，跳过 clone。
3. **文件名保持 ASCII**：`建站结账页契约.md` 这类名字在非 UTF-8 locale 的构建容器里
   可能在 checkout 阶段卡住，已全部改成 ASCII。

## 部署（Cloudflare Pages）

| 项 | 值 |
|---|---|
| 仓库 | `zerookok0/annamgourmet.vn` |
| 分支 | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| 环境变量 | `NODE_VERSION=22` |

`functions/` 必须在**仓库根**（Pages 才会识别 `/api/*`）；`_headers` / `_redirects` / `_routes.json`
在 `public/` 下，构建后落到 `dist` 根。

部署完跑一次自检（本地实测 20/20 通过）：

```bash
node scripts/check-contract.mjs https://你的域名
```

---

## Facebook 像素

ID 来源：`pixel.config.js`（唯一一处）。

| 事件 | 触发时机 | 关键参数 |
|---|---|---|
| `PageView` | 每次页面加载 | — |
| `ViewContent` | 商品详情页 | `content_ids=[SKU]`、`value`、`currency=VND` |
| `AddToCart` | 加购 / 改数量 | 同上 |
| `InitiateCheckout` | 点支付进入等待 | — |
| **`Purchase`** | **用户在结账页点提交、验证屏弹起的那一刻**（监听 connector 的 `bp:modal-open`，兜底 `bp:awaiting-panel`） | `value`、`currency=VND`、`content_ids`、`contents`、`num_items`、`order_id`、`eventID=order_number`（同号只发一次） |

CSP 已放行 `https://connect.facebook.net`（`script-src`）与 `https://www.facebook.com`（`connect-src`），
`script-src` 里没有 `nonce`/`hash`，不违反契约 §7.3。

---

## 结账页契约对照（要点）

- `/checkout` 的 DOM 在**解析期**就存在（`src/shell/checkout-template.html` → 构建注入 `index.html`），
  connector 在 defer 阶段一定能拿到 `#bp-card-number / #bp-card-expiry / #bp-card-cvc`。
- 三个卡字段是同源普通 `<input type="text">`，无框架、无 Shadow DOM、无 iframe。
- `#bp-total` 三处同源：文本 `159.200₫` / `data-amount="159200"` / `__BP_CART__.total_amount`；
  入口在右侧 Order summary，切配送方式时同步刷新。
- `#bp-error` 常驻空串；`#bp-submit` 只用 `aria-busy`，**不 disabled**；站点**不注册** `submit`/`click`
  的 `preventDefault`（只在冒泡阶段做本地快照）。
- **`bp:cart-ready` 必须同时 dispatch 到 `window` 和 `document`，并且在 DOMContentLoaded 之后补发**
  （connector 在 DCL 才绑定监听，解析期那一次它会漏掉 → 手里没有购物车 → 第一次点 Pay 无反应）。
  `syncCartBridge()` 每次 hydrate 都会补发，实测 `BPConnector.cart()` 能拿到正确金额与行数。
- 结账表单按越南本地习惯：**没有邮编 / 没有国家选择**，
  字段为 姓名、电话、Email、地址（门牌+街道）、Tỉnh/Thành phố（省/市，下拉）、Quận/Huyện（郡/县）、
  Phường/Xã（坊/社）、订单备注；`POST /api/checkout` 的快照里带 `district` / `ward`，`country` 固定 `VN`。
- **运费：自提和配送都是 0₫（免运费）**，Order summary 的 Delivery 恒显示 `Free`。
- 支付方式：**仅信用卡**（无 COD、无 PayPal —— 用的是「仅卡付版」bp 包）；配送方式默认门店自提（17 家门店）。
- 成功页 `/order/<order_number>`：订单摘要 + 自提门店 / 收货地址（地址含坊、郡、省市）。

---

## 重新抓取 / 重新生成

```bash
npm install
npm run crawl:list      # 分类树 + 全量列表（~3 分钟）
npm run crawl:products  # 4874 个详情页（~25 分钟）
npm run assets:css      # 主题 CSS + 依赖
npm run shell           # 抽取 header/footer/home 片段
npm run assets:img      # 图片下载 + webp 压缩（~20 分钟）
npm run data            # data/index.json + 分片 + cms.json
npm run build
```

`.cache/`（中间产物）、`dist/`、`.shots/`、`node_modules/` 已在 `.gitignore` 里。

---

## 已知取舍

- 只抓 **English + HCM Estella** 一个 store view（价格/库存以它为准）；语言切换控件保留但不跳越南语站。
- 首页轮播 / HIGHLIGHT 分区由本地数据渲染（原站是 AJAX 拉取）。
- 评价：原站绝大多数商品没有评论，按原站空态显示；详情页带可提交的评论表单（存本地）。
- 列表页价格用逗号千分位（`29,000₫`）、详情页用点（`159.200₫`）—— 原站本来就是两套写法，照抄。
