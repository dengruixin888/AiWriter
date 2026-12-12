# Windows 客户端免商业证书发布与 SmartScreen 防拦截实操指南

## 1. 为什么会出现 SmartScreen 拦截？

在未购买数千元/年的企业级 OV/EV 代码签名证书的情况下，Windows 10/11 会对首次从浏览器下载的 `.exe` 或安装包触发 **Microsoft Defender SmartScreen** 拦截弹窗：
> **“Windows 已保护你的电脑”**  
> *Microsoft Defender SmartScreen 阻止了无法识别的应用启动。运行此应用可能会导致你的电脑存在风险。*

这是微软基于“二进制文件信誉库（SmartScreen Reputation）”的通用拦截机制，并非程序本身包含病毒。

---

## 2. 官网下载页用户引导文案（降低用户流失率）

建议在官网下载页面直接放置友好的图文提示或折叠帮助，示例：

```markdown
### 💡 Windows 首次安装提示说明
由于 AiWriter 客户端为全新发布版本，若 Windows 弹出「Windows 已保护你的电脑」提示：
1. 点击弹窗中的 **「更多信息」**（More info）
2. 点击右下角出现的 **「仍要运行」**（Run anyway）
3. 程序通过本地只读沙箱运行，所有小说工程及 API 密钥均保存在您本机，请放心使用。
```

---

## 3. 免费消除 SmartScreen 拦截的官方途径：微软开发者安全白名单提交通道

即使没有购买 EV 证书，也可以通过微软官方提供的**免费分析与白名单通道（Microsoft Security Intelligence Submission）**提交误报消除：

1. **访问提交通道**：  
   打开 [Microsoft Security Intelligence - File Submission](https://www.microsoft.com/en-us/wdsi/filesubmission)
2. **选择提交类型**：
   - 选择 **Software developer**（软件开发者）；
   - 填写产品名称：`AiWriter`；
   - 填写版本号：`2.2.0`；
   - 上传编译打包出的 `AiWriter-Setup-2.2.0.exe`；
3. **提交说明（Sample Note）**：
   ```text
   This is our official novel-writing desktop application (AiWriter), built with Tauri and Rust.
   The software is safe, contains no malicious code, and stores data locally.
   Please analyze the file and add it to the trusted catalog to clear SmartScreen false warnings.
   ```
4. **审核周期**：
   微软自动化沙箱与分析团队通常在 **24 ~ 48 小时内** 完成审核并更新云端信誉库。一旦入库，全球 Windows 机器在联网状态下双击该版本的安装包将**不再弹出 SmartScreen 拦截**。

---

## 4. 应用内增量更新防篡改安全机制（Ed25519 签名）

尽管安装包未挂载商业 Authenticode 证书，Tauri 2 自身内置了**应用级 Ed25519 非对称加密更新签名**，完全免费且无法被中间人伪造：

1. **生成更新密钥对**（一次性）：
   ```powershell
   cd client
   npx tauri signer generate -w ~/.tauri/aiwriter.key
   ```
2. **配置说明**：
   - 终端会输出公钥（`pubkey`）和保密私钥；
   - 将公钥写入 `client/src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`；
   - 私钥保存在离线或云端部署机环境变量 `TAURI_SIGNING_PRIVATE_KEY` 中；
3. **安全效果**：
   用户安装好初始版本后，后续所有静默/增量升级包在下载后均由本地 Rust 原生内核校验 Ed25519 签名，若签名不符立即拒绝替换，保障生产运营的绝对安全。
