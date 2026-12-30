<h1 align="center">
  <img src="docs/images/routex.svg" alt="RouteX" width="100%">
</h1>

<p align="center">
  <strong>把多个 Clash 订阅合成一个固定链接。</strong><br>
  发布新规则后，在 Clash / Mihomo 刷新原订阅即可。
</p>

<p align="center">
  <a href="#快速上手">快速上手</a> ·
  <a href="#节点与策略组">节点分组</a> ·
  <a href="#分流规则">分流规则</a> ·
  <a href="#跨设备编辑">跨设备</a> ·
  <a href="#自托管">自托管</a>
</p>

![RouteX 订阅概览，展示四个来源的可用节点数、流量用量和启用状态](docs/images/sources.webp)

<p align="center"><sub>截图均来自本地演示环境。新配置自带 9,816 条 iKuuu 基础规则，订阅来源、节点组和个人规则由你添加。</sub></p>

## 快速上手

1. **添加订阅。** 在「订阅来源」粘贴 Clash YAML 链接，多个链接可按行批量导入。点击「刷新节点」，检查各来源的节点数、流量和到期时间。
2. **选择出口。** 在「节点与策略组」选择日常使用的订阅组。需要单独指定线路时，再建节点组、添加个人规则。
3. **生成链接。** 点击「生成订阅」，在「发布与同步」复制聚合链接，添加到 Clash Verge 或其他 Mihomo 客户端。

以后更换来源或调整规则，只需点击 **发布更新**，再在客户端刷新原链接。刷新会应用网页设定的默认节点，覆盖客户端上一次的临时选择。

只想试用？从「发布与同步 → 预览当前 YAML」下载配置文件，可跳过发布。

## 节点与策略组

同一批订阅可以按用途分组。例如，给 GPT 手动选定四个节点，给数据库设置一个优先节点和两个备用节点。选择「故障转移」后，客户端会在首选节点不可用时尝试备用节点。

![GPT 组手动选择四个节点，数据库组使用三个节点做故障转移](docs/images/groups.webp)

- **筛选节点** · 可限定订阅来源，再手动勾选、按名称或正则匹配，或选中全部节点。
- **切换线路** · 支持手动选择、自动测速和故障转移。测速和切换由客户端执行，网页不检测服务解锁状态。
- **来源异常** · 停用或拉取失败的来源会保留组名。专用组没有可用节点时回退到 `REJECT`，避免流量误走其他线路。

## 分流规则

个人规则从上到下匹配，**第一条命中即生效**。没有命中时，再使用 iKuuu 基础规则。

![选中两条域名规则批量修改出口，三个数据库 IP 在同一行显示](docs/images/rules.webp)

| 想做什么 | 在哪里操作 |
| --- | --- |
| 让几个域名改走同一条线路 | 在「我的规则」搜索地址或备注，勾选多条后点「改出口」 |
| 把多个 IP 放在同一行管理 | 在「添加规则 → 手动配置」选择「IP / 网段」，在匹配内容里每行填写一个 IP，共用一个出口 |
| 临时停用一条规则 | 关闭该行开关，保留地址和备注。批量操作后可撤销上一步 |
| 给某个默认域名单独指定出口 | 在「默认规则」搜索并选择新出口，系统会在「我的规则」顶部添加覆盖规则 |
| 调整整个类别的默认线路 | 在「分类策略」选择候选出口，把默认项放在第一位 |

「快速添加」会按行识别地址并分别建规则。粘贴网址或数据库连接串时，只保留主机名或 IP，去掉凭证和路径。域名默认包含子域名，单个 IP 精确匹配。

<details>
<summary>查看默认分流、订阅格式与节点命名规则</summary>

- 国内网站、爱奇艺与哔哩哔哩、Steam 登录与下载、学术网站默认直连。广告默认拦截，其他类别跟随主策略组。
- 支持包含 `proxies` 的 Clash YAML，保留 SS、VMess、VLESS、Trojan、Hysteria2 等协议参数。暂不支持 Base64 URI 订阅或只含 `proxy-providers` 的配置。
- 节点按 `[订阅名称] 节点名` 命名。同一来源的完全重复记录及明确的流量、到期提示会被过滤。旧版无前缀节点只在能唯一识别时自动迁移。
- 重命名节点组会同步更新引用。修改订阅名称后需刷新节点。默认出口选择订阅组时，会跟随该组当前选中的节点。
- 手动规则支持域名、域名关键词、IPv4 / IPv6 网段和部分 RAW 规则。空白规则、重复组名、危险正则和循环引用会触发校验。

</details>

## 跨设备编辑

| 入口 | 打开时读取 | 换设备后如何继续 |
| --- | --- | --- |
| 首页 `/` | 当前浏览器自动保存的草稿 | 在原设备「发布与同步」复制编辑凭证，到新设备恢复配置，或导入 JSON 备份 |
| 管理后台 `/admin` | 服务器上绑定的已发布配置 | 用管理员账号登录。未发布的修改只在当前页面保留，离开前请发布或导出备份 |

> **同一条订阅建议固定从一个入口维护。** 后台发布后，首页旧草稿不会自动同步。若两边绑定了同一条订阅，从旧草稿再次发布可能覆盖新配置。
>
> 聚合链接可用于获取节点，编辑凭证可以修改配置。备份可能包含订阅地址和编辑凭证，请勿公开分享或提交到 Git。

## 自托管

### PostgreSQL

准备 Node.js 22.9+ 和 PostgreSQL 16。在仓库根目录安装依赖并创建独立数据库。

```sh
npm ci
createdb -h 127.0.0.1 routex
```

在 `.env.local` 中填写连接地址，将 `your_username` 换成本机 PostgreSQL 用户名。

```dotenv
DATABASE_URL=postgresql://your_username@127.0.0.1:5432/routex
```

```sh
npm run db:init
npm run dev -- --hostname 127.0.0.1
```

打开 [本机工作区](http://127.0.0.1:3000)。初始化可重复执行，已有配置会保留。此模式从仓库读取[内置规则](lib/base-rules.json)，无需连接 Supabase。

- **跨设备使用** · 本机地址只适用于同一台电脑。其他设备可导入下载的 YAML，或通过它们能访问的 HTTPS 地址订阅。刷新订阅时需保持 RouteX 和数据库运行。
- **单管理员登录** · 先发布一条配置，再按[管理员指南](ADMIN.md)绑定已有 ID。仅支持 PostgreSQL 和单个 Node.js 进程，启用后原订阅链接保持不变。

<details>
<summary>使用 Supabase 与 Vercel 部署</summary>

不设置 `DATABASE_URL` 时，应用会使用 Supabase。仓库提供了默认项目参数。自建服务请先在自己的项目中执行 [supabase/schema.sql](supabase/schema.sql)，再在本地或 Vercel 配置以下变量。

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

脚本会初始化项目表、RLS 和 RPC。当前配置通过 `security invoker` RPC 读写，无需 service role。只有旧版 `/api/save` 等兼容接口需要服务端 `SUPABASE_SERVICE_ROLE_KEY` 和旧 `configs` 表。不要把私钥放入 `NEXT_PUBLIC_` 变量，或将 `.env.local` 提交到 Git。

```sh
vercel link --project routex
vercel deploy
vercel deploy --prod
```

PostgreSQL 与 Supabase 的已发布配置相互独立。跨存储迁移时，先导出 JSON，再到目标环境导入并发布。新环境会生成新的订阅链接，不复用原 ID。

</details>

## 开发与验证

项目使用 Next.js 16.3。开发前请查看 `node_modules/next/dist/docs/` 中对应版本的文档。

```sh
npm test
npm run lint
npm run build
```

测试使用隔离的订阅样本，无需个人订阅或在线数据库。[规则提取脚本](scripts/extract-base-rules.mjs)可从本机 Clash 缓存更新基础规则，执行前请检查输入文件路径。

## 接口

| 接口 | 用途 |
| --- | --- |
| `POST /api/preview` | 传入 `{ config }`，预览节点、用量、分组、规则统计和警告 |
| `POST /api/render` | 传入 `{ config }`，生成当前草稿的 Clash YAML |
| `GET /api/rules?q=…&page=1` | 搜索默认规则，每页 30 条 |
| `POST /api/config` | 传入 `{ config }`，创建配置并返回 `id` 和 `editKey` |
| `PUT /api/config` | 传入 `{ id, editKey, config }`，更新原订阅 |
| `GET /api/config?id=…` | 通过 `X-RouteX-Edit-Key` 请求头验证编辑凭证，恢复配置 |
| `GET /api/sub?id=…` | 获取已发布配置的最新聚合 YAML |
| `GET /api/sub?c=…` | 兼容旧版压缩配置链接 |

订阅来源仅支持公网 HTTP / HTTPS 地址。每次重定向都会重新校验并固定 DNS 解析结果，同时限制请求耗时和响应大小。Clash TUN 使用 fake-IP 时，服务通过加密 DNS 获取真实公网地址后继续校验。
