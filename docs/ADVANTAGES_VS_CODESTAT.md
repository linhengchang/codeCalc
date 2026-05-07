# CodeCalc 相比 CodeStat 的优势

## 一、总览

旧项目 `codestat` 的核心思路是：

- AI 写代码时记录“行内容集合”
- commit 时拿 staged diff 的行内容去和这些集合匹配

新项目 `codecalc` 的核心思路是：

- AI 写代码时记录“patch event”
- commit 时拿 staged diff 去消费这些 event

所以 `codecalc` 的方向更接近真正的“变更归属系统”，而不仅仅是“字符串匹配统计器”。

---

## 二、核心优势

### 1. 数据模型更强

`codestat`：

- 核心状态是 `pending.json + wal`
- 更偏“记录行内容”

`codecalc`：

- 核心状态是本地 SQLite
- `events` 里存的是 patch event
- `settlements` 里存的是结算结果
- `uploads` 里存的是待重试上传

优势：

- 更适合做审计
- 更适合做失败恢复
- 更适合演进更精确的归属算法

### 2. partial commit 更友好

`codestat`：

- 对 partial commit 的处理不稳
- 容易出现文件级状态清理过头的问题

`codecalc`：

- 已支持基础片段级消费
- staged hunk 没法整块命中时，会退化到按 `+/-` 行内容计数做部分消费
- 剩余未消费 patch 会保留在本地库里，留给后续 commit

这意味着：

- 对 `git add -p` 更友好
- 比旧方案更不容易丢账

### 3. 有 Unknown 分类

`codestat`：

- 基本是 AI / Human 二分

`codecalc`：

- 支持 AI / Human / Unknown

优势：

- 对大块无法稳定判断的改动更保守
- 减少误报

### 4. 本地状态和上传队列更完整

`codecalc` 有：

- 本地事件库
- 本地结算表
- 本地失败上传队列
- 手动重试命令

相关入口：

- `node ~/.codecalc/bin/codecalc.js status`
- `node ~/.codecalc/bin/codecalc.js settle-preview`
- `node ~/.codecalc/bin/codecalc.js retry-uploads`

### 5. 企业交付能力更强

`codecalc` 已经补上：

- 安装清单 `install-manifest.json`
- 标准卸载 / 完全卸载 / 按仓库卸载
- Claude / Cursor / Codex 接入
- Windows PowerShell 安装脚本
- `tar.gz` 分发包结构

而 `codestat` 虽然在某些平台脚本上更成熟，但整体企业分发形态没有 `codecalc` 现在这么系统化。

---

## 三、当前仍然没完全领先的地方

### 1. Windows 旧项目更成熟

`codestat` 原本就有较完整的 Windows 安装思路。

`codecalc` 虽然已经补了：

- `client/install.ps1`
- `client/uninstall.ps1`

但当前还没有在真实 Windows 环境完成验收。

### 2. 旧项目在某些现网 Claude 配置上更接近已有使用习惯

`codecalc` 现在已支持 Claude / Cursor / Codex 基础接入，但兼容性还需要真实环境验证。

### 3. partial commit 还只是基础版

`codecalc` 现在已经比 `codestat` 更强，但还没到最终理想状态：

- 还缺完整上下文窗口匹配
- 还缺更稳的重复行处理

---

## 四、适合怎么理解

可以这样理解：

- `codestat` 更像第一代“AI 行内容统计工具”
- `codecalc` 更像第二代“基于 patch event 的归属系统”

也就是说：

- `codestat` 更偏快速可用
- `codecalc` 更偏正确方向和后续演进能力
