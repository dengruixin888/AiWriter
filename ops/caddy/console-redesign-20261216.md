# 后台重构发布记录

新版后台于 2026 年 12 月 16 日 07 时 16 分 39 秒 UTC 发布，对应新加坡时间 15 时 16 分 39 秒。正式域名为 `aiwriter.aixoai.com`，发布标识为 `20261216-console`。

本轮采用深墨色导航、暖白内容区、铜橙强调色和衬线标题。重新制作登录页、整体导航、工作台、用户列表、会员权益、技能与提示词目录、系统资源页，并统一模型、客服、社区、举报、计费、团队和复核页面的表格、表单、抽屉及空状态。

页面搜索支持 Ctrl 或 Cmd 加 K、多词检索、方向键选择和回车导航。移动侧栏和搜索弹窗提供焦点约束、背景 inert 与滚动锁定。深色模式和 390 × 844 手机视口已实际预览。

依据当前后端能力，用户页隐藏资料编辑、启停、批量编辑、分组和自定义属性入口。新建用户、会员调整和删除入口保留。本轮没有增加缺失的用户编辑与启停接口。

## 发布文件和运行位置

- MCP cloudssh 服务器为 9，名称为帷云-美国，地址为 `50.2.59.47`。
- 本地发布包为 `E:/AiWriter/output/console-redesign/20261216-console.tar.gz`，大小为 3,323,951 字节。
- 发布包 SHA-256 为 `b54c8e23c720ac33f10f032dbeda1cd323afa878ab0fa0c71b85fe4a679097d1`。
- 服务器发布目录为 `/opt/aiwriter/releases/20261216-console`，包含 `dist`、`source/admin-console` 和 `release-manifest.json`。
- Caddy 持久化卷站点目录为 `/data/aiwriter/releases/20261216-console`。宿主机对应 `/var/lib/docker/volumes/caddy_data/_data/aiwriter/releases/20261216-console`。
- 共 129 个构建文件通过上传后的 SHA-256 校验。站点目录另保留 79 个旧版带哈希资源，供已经打开旧页面的浏览器继续加载。
- 发布包包含当前工作区的前端源码，清单注明包含未提交修改。环境密钥、依赖目录和构建缓存未打入源码包。
- 后端运行目录仍为 `/opt/aiwriter/releases/20261215/source`，Compose 项目为 `source`。

## 验证结果

- `pnpm build` 成功，构建流程包含 Vue TypeScript 检查及 3 项国际化完整性检查。
- 9 个相关测试文件共 103 项测试通过，覆盖导航权限、页面搜索与键盘交互、登录、用户列表、技能、提示词、工作队列及路由。
- 修改文件的定向 ESLint 与差异空白检查通过。
- 128 个非 HTML 构建文件的公网响应与本地构建哈希一致。源站 `index.html` 哈希一致，公网首页、登录和管理路由引用的构建入口一致。Cloudflare 会向 HTML 注入安全脚本，因此公网 HTML 使用入口引用校验。
- 正式域名的新版登录页已实际预览，原管理员账号登录成功，工作台和用户列表已显示真实数据。该次用户页检查未捕获控制台错误或警告。
- 健康检查返回 `UP`，后端、PostgreSQL 和 Redis 容器保持 healthy。
- 公共配置中的 `payment_enabled` 和 `subscription_enabled` 均为 false。
- 同机的 `aixoai.com`、`www.aixoai.com`、`shop.aixoai.com` 和 `tg.aixoai.com` 均返回 HTTP 200。

## 网关与缓存

Caddy 配置仍位于 `/opt/caddy/Caddyfile`，采用原位写入并平滑重载，保留单文件绑定的 inode。站点切换仅更新 writer 的静态目录。

2026 年 12 月 16 日 07 时 27 分 45 秒 UTC 补充缓存规则。HTML 与非带哈希文件响应使用 `Cache-Control: no-cache`，公网登录页和 `index.html` 的响应头已验证。`/assets/*` 在源站使用 `public, max-age=31536000, immutable`。已缓存的 Cloudflare 资源仍可能显示原有 4 小时缓存头，文件名包含内容哈希，更新时会使用新地址。API 与健康检查继续由各自代理处理。

## 备份与回退

- 切换前的 Caddy 配置备份为 `/opt/caddy/Caddyfile.before-console-20261216T071639Z`。
- 缓存调整前的配置备份为 `/opt/caddy/Caddyfile.before-console-cache-20261216T072745Z`。
- 旧前端目录 `/data/aiwriter/releases/20261215` 保留。
- 如需回退，读取最新配置并保存副本，仅将 writer 站点的根目录改回旧目录。先校验配置，再保留 inode 原位写入并平滑重载，保留其他站点的后续变更。
- 服务器保存 `activation.json`、`validation.json` 和 `cache-policy.json`，可追溯切换和验证结果。

## 当前限制

SMTP 和真实模型供应商凭据尚未配置，邮件找回密码和实际模型生成仍未验证。用户资料编辑、账号启停和批量编辑缺少对应后端接口，入口已隐藏。生产数据库、Redis、JWT、加密密钥与管理员密码沿用现有配置。付费功能继续关闭。本轮没有发布桌面客户端安装包。
