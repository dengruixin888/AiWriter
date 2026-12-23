# 第三方来源说明

## sub2api 支付模块

AiWriter 的支付前端包含源自 sub2api 的组件、类型、配置和页面。本次 Java 支付模块移植参考其渠道接口、请求字段和订单处理流程，并适配 AiWriter 的 UUID、SVIP 与积分数据模型。

- 上游仓库为 `https://github.com/Wei-Shaw/sub2api`。
- 本次参考的本地提交为 `6f43986c376d76144cb39c7a562c179e19ac7439`。
- 上游根目录 `LICENSE` 标识 GNU Lesser General Public License version 3。原文副本保存在 `LICENSES/sub2api-LGPL-3.0.txt`。
- 参考实现位于上游 `backend/internal/payment`、`backend/internal/service/payment_*`、`frontend/src/components/payment`、`frontend/src/api/payment.ts` 及相关页面。
- AiWriter 的相关实现位于 `backend/src/main/java/com/aiwriter/backend/billing`、`admin-console/src/components/payment`、`admin-console/src/api/aiwriterPayment.ts`、`admin-console/src/views/user/AiWriter*` 与 `admin-console/src/views/admin/studio/PaymentOperations.vue`。

2026 年 12 月 16 日的改动包括 Java 网关适配、加密渠道配置、订单配置快照、独立支付收件与权益事务、退款恢复、UUID 与整数金额接口，以及 AiWriter 风格的购买和渠道管理页面。既有前端仍保留部分原页面，当前购买流程路由使用 AiWriter 专用页面。

此说明记录来源与修改范围，不替换适用文件的上游许可和版权声明。分发时需一并保留适用许可、来源信息及相应修改后的源代码。
