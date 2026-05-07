# CodeCalc 实现总览

## 一、统计是怎么触发的

CodeCalc 的最终统计不是在 AI 一写完代码时立刻产生，而是在 `git commit` 时触发。

和旧项目类似，最终统计仍然发生在 commit 阶段；但新项目把整条链路拆成了两个阶段：

1. AI 写代码时：记账
2. commit 时：结算

---

## 二、第一阶段：AI 写代码时

当 Claude / Cursor / Codex 这类 AI 工具修改文件后，会触发 AI post hook。

当前入口：

- `client/hooks/ai-post-edit.js`

这个阶段只做一件事：

- 把这次 AI 编辑记录成 patch event，写入本地数据库 `events`

具体逻辑：

1. 优先读取工具提供的结构化 patch
2. 如果没有结构化 patch，则比较旧文本和新文本，生成 patch
3. 将 patch event 落到本地 SQLite

这个阶段的特点：

- 不会直接上报服务端
- 不会立刻出现在统计页面
- 只是先把 AI 改动“记账”

---

## 三、第二阶段：commit 时结算

真正的归属统计发生在 `git commit` 时。

当前入口：

- `client/hooks/git-commit-msg.js`

触发流程：

1. 开发者执行 `git commit`
2. Git 触发 `commit-msg` hook
3. hook 读取 `git diff --cached --unified=3`
4. 解析 staged patch
5. 从本地数据库读取还没消费的 AI events
6. 对 staged patch 和 AI events 做归属结算
7. 产出：
   - AI 行数
   - Human 行数
   - Unknown 行数
8. 把结果追加到 commit message
9. 写本地 `settlements`
10. 异步上传服务端

所以准确说：

- AI 写代码时：记账
- commit 时：结算

---

## 四、当前核心实现逻辑

### 1. AI 工具编辑文件

入口：

- `client/hooks/ai-post-edit.js`

逻辑：

1. 优先吃结构化 patch
2. 没有结构化 patch，就用前后文本生成 patch
3. 把 patch event 落到本地 SQLite 的 `events`

### 2. commit 触发结算

入口：

- `client/hooks/git-commit-msg.js`

逻辑：

1. 解析 staged diff
2. 调用 `client/lib/attribution.js`
3. 先尝试整块 hunk 精确匹配
4. 如果整块匹配不到，就退化到“按 `+/-` 行内容计数做基础 partial commit 消费”
5. 命中的部分记 AI
6. 剩余部分记 Human 或 Unknown
7. 剩余未消费的 event patch 会写回数据库，留给后续 commit

### 3. 上传与查看

上传逻辑：

- `client/lib/upload.js`

失败队列与重试：

- `client/lib/store.js`
- `client/lib/retry.js`

服务端入口：

- `server/bin/codecalc-server.js`

页面渲染：

- `server/lib/page.js`

---

## 五、和旧项目的主要区别

旧项目 `codestat` 的核心思路更接近：

- AI 写代码时记录“行内容集合”
- commit 时拿 staged diff 的行内容去匹配这些集合

新项目 `codecalc` 的核心思路是：

- AI 写代码时记录“patch event”
- commit 时拿 staged diff 去消费这些 event

所以新项目的优势主要在：

1. 数据模型更强
   - 不是只记文本行
   - 而是记编辑事件

2. partial commit 更友好
   - 现在已经支持基础片段级消费
   - 剩余未消费 patch 会保留到后续 commit

3. 有 `Unknown` 分类
   - 对无法稳定判断的改动更保守

4. 本地状态更完整
   - 有本地数据库
   - 有本地结算表
   - 有失败上传队列

5. 企业交付形态更完整
   - 安装清单
   - 标准卸载 / 完全卸载 / 按仓库卸载
   - Claude / Cursor / Codex 接入

---

## 六、当前边界

当前实现已经能工作，但仍然有这些边界：

1. 最终统计仍然是在 commit 时触发，不是实时页面更新
2. partial commit 目前是基础片段消费，不是完整上下文模型
3. AI 工具接入已覆盖 Claude / Cursor / Codex，但还没覆盖更多工具
4. Windows 安装脚本已补，但还需要真实 Windows 环境验收

---

## 七、后续优化时最值得优先看的文件

如果后面要继续优化，建议优先看这些文件：

- `docs/TRIGGER_FLOW.md`
- `docs/IMPORTANT_LOGIC.md`
- `docs/ENTERPRISE_INSTALL.md`
- `client/hooks/ai-post-edit.js`
- `client/hooks/git-commit-msg.js`
- `client/lib/attribution.js`
- `client/lib/store.js`
