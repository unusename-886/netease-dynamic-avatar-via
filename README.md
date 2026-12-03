# 网易云动态头像 · Via 手机版

> 在手机 **Via 浏览器**里点一下，给自己的网易云音乐账号换成**会动的头像**（GIF / 动画 WebP）。
> 纯用户脚本，不用电脑、不用装 Python、不用连数据线开 F12。

![version](https://img.shields.io/badge/version-1.2-c20c0c)
![platform](https://img.shields.io/badge/platform-Via%20%7C%20Android-1a9e5c)
![license](https://img.shields.io/badge/license-MIT-blue)
![maintained](https://img.shields.io/badge/maintained-as--is-lightgrey)

> **⚠️ 随时会失效，不承诺维护。**
> 这套流程依赖网易云未公开的内部接口（NOS 直传 + 风控 `checkToken`），对方任何一次前端改版都可能让它当场失效。这属于这类工具的正常寿命，不是 bug。
> 用之前先接受这一点：**能用就用，挂了自己看着办**。Issue 里报「失效了」不会有修复承诺；真失效了，下面的「维护」一节写了怎么自己救。

---

## 为什么需要它

网易云网页版「更换头像」这条路上有个坑：

```
你选一个动图 → POST /upload/img/op（服务端裁切）→ 重新编码成静态 JPEG → 动画帧全丢
```

所以网上流传的「GIF 改名成 .jpg」早就没用了。不是网易云不支持动画头像，而是那个**裁切接口把动图压成了单帧 JPEG**。

**绕法**：跳过 `/upload/img/op`，把动画 WebP 的原始字节直接怼到网易云对象存储（NOS），然后拿**原始的 docId** 去调设置头像的接口。

```
走 op 裁切        → 魔数 ff d8 ff e0 = JPEG，1 帧，不动
跳过 op + 原始docId → 魔数 52 49 46 46 = RIFF/WEBP，27 帧，动
```

这个脚本干的就是这件事。全程在浏览器里跑，请求都带着你自己的 Cookie。

---

## 装上它

先有 Via：**[via.viayoo.com](https://vi.viayoo.com/)** ｜ [Google Play](https://play.google.com/store/apps/details?id=mark.via.gp) ｜ [酷安](https://www.coolapk.com/apk/mark.via) ｜ [官网](https://viayoo.com/)

脚本本体由 Via 自带的脚本管理加载，不需要装 Tampermonkey：

1. 从本仓库下载 `netease-dynamic-avatar-via.user.js`
2. Via → 菜单 → **设置** → **脚本** → 右上角 **+** → **从文件导入** → 选中它
3. 确认脚本开关是**开启**状态

没有自动更新，以后要升级就重新导入一次覆盖。

---

## 用它

1. 打开 https://music.163.com ，**确认已登录**（右上角有头像）
2. 页面加载完，顶部出现一条**绿色**横幅：`动态头像 v1.2 · 已加载`
   - **没看到横幅 = 脚本没注入**，回去检查脚本开关
   - **横幅变红 = 有步骤失败**，红条上直接写着原因（凭证失败 / 上传失败 / 风控 key 轮换…）
3. 右下角红色按钮 **「设动态头像」** → 点它 → 选文件
4. 底部黑色面板实时打印每一步：取凭证 → 直传 NOS → 设头像 → 回读验证帧数

横幅就是这套脚本唯一的仪表盘，只有两种颜色：

| 颜色 | 含义 |
|---|---|
| 🟢 绿 | 一切正常：脚本已加载 / 正在执行 / 设头像成功（文字里带帧数） |
| 🔴 红 | 卡住了，红条文字就是原因 |

执行过程中绿条会写明到哪一步了（`正在申请上传凭证…` / `正在上传图片…` / `成功，27 帧`）。右上角 **×** 可以收掉横幅；再点按钮或下次出错时会自动回来。

看到这句就算成功：

```
回读魔数=RIFF  动画帧数=27  体积=113204
动态头像 v1.2 · 成功，27 帧
```

然后**杀掉网易云 App 重进**（头像有本地缓存，不重进看不到动效）。

---

## 文件要求

| 项 | 要求 |
|---|---|
| 格式 | 动画 WebP 最稳（GIF 需要先转） |
| 比例 | **1:1**，否则客户端显示时会被裁成圆 |
| 尺寸 | 180 ~ 240 px |
| 帧数 | 10 ~ 27 帧 |
| 体积 | **< 5 MB**（硬限制），实际 100 KB 左右最稳 |

手机端转 GIF → 动画 WebP 可以用 [EzGIF](https://ezgif.com/gif-to-webp)、[Convertio](https://convertio.co/gif-webp/) 这类在线工具，选「Crop to square」再导出。

---

## 它是怎么工作的

```
┌─────────────────────────────────────────────────────────┐
│  Via 浏览器 (music.163.com，已登录)                      │
├─────────────────────────────────────────────────────────┤
│  1. POST /api/nos/token/alloc      → token / objectKey   │
│                                        / docId           │
│  2. GET  wanproxy.127.net/lbs      → 就近上传节点         │
│  3. POST {node}/yyimgs/{key}?complete=true                │
│         headers: x-nos-token, Content-Type: image/webp    │
│         body: 原始 WebP 字节  ← 动画就是这一步保住的       │
│  4. WM.getToken(风控key)           → checkToken           │
│  5. POST /api/user/avatar/upload/v1                       │
│         imgid={原始docId}&checkToken={...}                │
│  6. GET 返回的头像 URL，读前 4 字节验魔数 + 数 ANMF 块     │
└─────────────────────────────────────────────────────────┘

✗ 全程不碰 /upload/img/op —— 那是杀手
```

### 接口速查

| 项 | 值 |
|---|---|
| bucket | `yyimgs` |
| 凭证 | `POST /api/nos/token/alloc`（form-urlencoded） |
| 上传节点 | `https://wanproxy.127.net/lbs?version=1.0&bucketname=yyimgs` 的 `upload[]`，兜底 `nosup-hz1.127.net` |
| 上传 | `POST {node}/yyimgs/{objectKey}?offset=0&complete=true&version=1.0` |
| 上传头 | `x-nos-token` + `Content-Type: image/webp` |
| 设头像 | `POST /api/user/avatar/upload/v1`，body `imgid=&checkToken=` |
| 风控 key | `bd5d2f973ef74cd2a61325a412ae54d9`（`WM.getToken`） |
| **必须跳过** | `GET /upload/img/op?id=&op=yyy` |

---

## 出问题了

| 现象 | 原因 / 怎么修 |
|---|---|
| 顶部没绿条 | 脚本没注入。检查 Via 脚本开关；或页面还没加载完，下拉刷新一次 |
| 顶部红条：`取凭证失败` | 没登录，或页面是移动版布局。切「桌面版网站」再试 |
| 顶部红条：`风控 key 已轮换` | `RISK_KEY` 过期了，见下方「维护」 |
| 顶部红条：`图片上传失败 4xx` | `x-nos-token` 约 1 小时过期，重新点按钮会重新取 |
| 顶部红条：`回读不是动画` | 源文件只有一帧，或者你拿静态图当动图 |
| 按钮点了没反应 | 文件选择必须由点击同步触发；直接在面板里重试一次 |
| 头像变了但还是静的 | 你走的是官方「更换头像」UI，不是这个脚本。用脚本按钮重来 |
| 显示是静态但 App 里动 | 正常，CDN 按 URL 后缀返回 `image/jpg`，内容确实是 WebP。重开 App 看 |
| 超过 5MB | 降到 180×180、10~15 帧、质量 70，体积能小 60% |

### 维护（失效了怎么办）

**本仓库不承诺跟进网易云改版。** 能自己动手的，按顺序排查：

1. **`WM.getToken` 返回空 / 红条报风控 key** —— 最常见。打开
   `https://s3.music.126.net/web/s/pt_profile_update.js`，搜 `WM.getToken("`，
   把引号里那串 32 位 hex 替换脚本第 60 行左右的 `RISK_KEY`。
2. **取凭证 404 / 返回码变了** —— `/api/nos/token/alloc` 路径或参数动了，去网页版 F12 重新抓一遍。
3. **设头像 404** —— `/api/user/avatar/upload/v1` 改名了，同上重新抓包。
4. **头像一动就变回静态** —— 说明网易云把 `op` 那层重编码加到了服务端别处，「跳接口」这条思路本身失效了。

实在不行，去看 [协议原文](https://github.com/yuan-dev39/netease-dynamic-avatar/blob/main/references/protocol.md)，那是目前最完整的抓包记录。

---

## 已知问题

- `RISK_KEY` 硬编码在源码里，是「随时会坏」的依赖，坏了要手动更新（脚本会明确报错，不会静默失败）。
- 全部依赖未公开接口，网易云改版即失效。**不承诺维护。**
- 脚本假设页面是同源 iframe 结构（`#g_iframe`），改版后要跟着调。
- 只支持单个账号手动操作，没有批量。
- 横幅常驻在页面顶部，会盖住网易云自己的顶栏；点右上角 **×** 收掉。

---

## 和已有项目的关系

这套接口逆向不是新东西。GitHub 上 [yuan-dev39/netease-dynamic-avatar](https://github.com/yuan-dev39/netease-dynamic-avatar)（MIT）已经把完整协议、风控 key、`skip /upload/img/op` 的思路全部公开了，走的是 **Python + Claude/DSH skill + 电脑浏览器 Console** 路线。

本项目的差别只有一个，但很实际：

| | netease-dynamic-avatar | 本项目 |
|---|---|---|
| 运行环境 | 电脑 + Python + 浏览器 F12 | **手机 Via 浏览器** |
| 装法 | git clone / 一行 curl | 导入一个 `.user.js` |
| 交互 | 复制粘贴 Console 代码 | **点一个按钮** |
| 转码 | 需要 Pillow | 用在线工具，或不管（直接喂动画 WebP） |

GreasyFork 上目前没有同类「动态头像」脚本。想做的话，手机端点按钮这条路是空的。

---

## 红线

- 只对**自己的**账号用，别碰别人的
- 不拿违规图片当头像
- 不要把 `MUSIC_U`、`__csrf`、`checkToken` 提交到仓库或截图里

## License

MIT
