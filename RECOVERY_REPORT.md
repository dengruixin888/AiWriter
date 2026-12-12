# AiWriter EXE 恢复结果

## 输入文件

- `AiWriter.exe`
- PE x64 GUI 程序
- Tauri + Rust 原生后端
- 内嵌前端资源采用 Brotli 压缩

## 已恢复

- `index.html`
- `startup.js`
- `assets/` 下的 JavaScript 和 CSS bundle
- `logos/` 下的 PNG 资源

前端 bundle 已从 EXE 中提取并解压，保留了模块依赖、界面逻辑、工具调用协议、提示词、数据库 SQL 文本和中文界面文本。

## 仍需反编译的部分

Rust 后端已编译为 x64 原生机器码。原始 Rust 工程文件、变量名、注释和 Cargo 配置未嵌入 EXE；后端需要使用 Ghidra、IDA、Binary Ninja 或 rizin 进行反汇编/反编译。EXE 中保留了较多 Rust 路径、PDB 标识、函数相关字符串和数据库结构，可作为分析线索。

## 快速预览

用静态服务器打开 `index.html` 可以查看前端资源结构。Tauri 原生 API 在浏览器环境中会缺失，桌面功能需要补写 mock 或重新连接 Rust 命令。
