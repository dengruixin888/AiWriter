# AiWriter Admin Console

独立后台管理前端，复用 Sub2API 的 Vue 3 管理台界面与样式。

## Development

```powershell
npm install
npm run dev
```

默认地址：`http://127.0.0.1:5174`。

通过 `VITE_API_BASE_URL` 指向 AiWriter Spring Boot API，默认建议：
`http://127.0.0.1:8081/api/v1`。

管理员账号由 AiWriter 后端的 `app_user.role = ADMIN` 控制。后端启动时可通过
`AIWRITER_BOOTSTRAP_ADMIN_EMAIL` 自动提升指定邮箱账号。

Sub2API 中 AiWriter 尚未实现的管理模块保留原页面入口，并显示不可用状态，不影响已接通的总览、用户、用量、审计、套餐和订单操作。
