# CodeCalc 重要逻辑说明

## 一、归属判断逻辑

CodeCalc 不是通过代码风格猜 AI，而是通过 patch 事件做归属。

核心链路：

1. AI 写代码时记录 patch event
2. commit 时读取 staged diff
3. 用 staged diff 的 hunk 与 patch event 做匹配
4. 精确命中记为 AI
5. 未命中小改动默认记为 Human
6. 未命中大块改动在允许时记为 Unknown

当前第一版实现位置：

- `client/hooks/ai-post-edit.js`
- `client/hooks/git-commit-msg.js`
- `client/lib/attribution.js`

---

## 二、为什么要有 Unknown

复杂场景下，强行把所有行都打成 AI 或 Human 会误判。

所以增加 Unknown：

- 提升保守性
- 降低误报
- 给后续更细粒度归属留空间

当前策略：

- 没有匹配到 AI event 的 hunk
- 且改动规模较大
- 如果配置 `allowUnknown=true`
- 则记为 Unknown

---

## 三、为什么一定要本地落库

本地数据库的意义：

1. AI event 先记账，commit 时再结算
2. 上传失败时能缓存
3. 安装后能查本地状态
4. 后续支持 partial commit 精细消费

不落库的话，整个系统会退化成一次性脚本，很难做稳定统计。

---

## 四、安装为什么要有 install-manifest

企业版安装不能只“往当前 repo 写一个 hook”。

必须记录：

- 安装过哪些仓库
- 哪些 hook 被修改过
- 安装目录在哪里
- 配置文件路径在哪里

否则卸载时无法安全恢复。

安装清单文件：

- `~/.codecalc/install-manifest.json`

---

## 五、hook 注入策略

CodeCalc 不直接粗暴覆盖用户所有 hook，而是在 `commit-msg` 中注入一个带 marker 的 block：

- `# CODECALC_HOOK_BEGIN`
- `# CODECALC_HOOK_END`

这样做的好处：

1. 卸载时可以精确删除自己的 block
2. 不强依赖整个 hook 文件都归 CodeCalc 管
3. 便于和用户已有逻辑共存

当前还没做的增强：

- 与更复杂的已有 hook 自动合并策略
- 更完整的外部改动回滚

---

## 六、统计是怎么触发的

触发并不是后台轮询，而是事件驱动：

1. AI 改代码
2. 记录 patch event
3. 用户 `git commit`
4. `commit-msg` hook 自动结算
5. 本地写 settlement
6. 异步上传服务端
7. 上传成功后顺带尝试消费本地失败上传队列

所以这个系统天然是“按提交统计”的。

---

## 七、partial commit 基础消费

当前已经支持一种基础的 partial commit 消费：

1. staged hunk 如果不能整块命中 event patch
2. 就退化到按 `+/-` 行内容计数做部分消费
3. 命中的那部分算 AI
4. event 中剩余未消费的行继续留在本地数据库，等待后续 commit

这比“整块命中才算 AI”更适合部分暂存。

但它仍然不是最终模型，因为它还没有做到：

- 基于上下文的精细片段消费
- 更稳的重复行定位
- 跨 hunk 的归属追踪

---

## 八、企业卸载策略

标准卸载：

- 删除所有登记仓库中的 CodeCalc hook block
- 删除 `~/.codecalc/bin`
- 删除 `~/.codecalc/hooks`
- 删除 `~/.codecalc/lib`
- 删除安装清单
- 保留配置和数据库

完全卸载：

- 在标准卸载基础上
- 再删除整个 `~/.codecalc`

按仓库卸载：

- 只删除指定 repo 的 hook block
- 不影响其他 repo

---

## 九、AI 工具全局 hook 接入

安装器当前会尝试接入：

- `~/.claude/settings.json`
- `~/.cursor/hooks.json`
- `~/.codex/config.toml`

写入的目标是 AI 编辑后的 post hook，让工具在 Edit/Write 之后调用：

- `node ~/.codecalc/hooks/ai-post-edit.js`

这样员工装完以后，不需要自己手工去改 Claude/Cursor/Codex 配置。

---

## 十、当前版本的边界

已经具备企业分发基础能力，但还不是最终版，当前边界主要有：

1. Claude/Cursor/Codex 已支持基础全局接入，但未覆盖更多 AI 工具
2. 已实现基础上传失败自动重试，但没有长期后台 worker
3. partial commit 已支持基础片段级消费，但不是完整上下文模型
4. 已实现基础安装回滚，但不覆盖所有外部改动
5. 未实现服务端权限与登录控制

这些是下一阶段重点。
