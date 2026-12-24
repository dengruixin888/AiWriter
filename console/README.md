# AiWriter Admin Console

独立后台管理前端，复用 Sub2API 的 Vue 3 管理台界面与样式。

## Development

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

默认地址：`http://127.0.0.1:5174`。

通过 `VITE_API_BASE_URL` 指向 AiWriter Spring Boot API，默认建议：
`http://127.0.0.1:8081/api/v1`。

管理员账号由 AiWriter 后端的 `app_user.role = ADMIN` 控制。仅在系统尚无管理员、账号邮箱已验证且明确配置 `AIWRITER_BOOTSTRAP_ADMIN_EMAIL` 时，后端才在启动时授予首个管理员权限。

Sub2API 中 AiWriter 尚未实现的管理模块保留原页面入口，并显示不可用状态，不影响已接通的任务、用户、技能和提示词管理。会员菜单跟随 `subscription_enabled` 开关。

支付管理已接入“会员与积分”，用户购买与订单流程使用 AiWriter 的 UUID、SVIP 和积分账本。付费默认关闭，功能范围、渠道配置与验收限制见[支付移植记录](../docs/PAYMENT_MODULE_MIGRATION.md)。
