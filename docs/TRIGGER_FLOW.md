# CodeCalc 统计触发链路

## 总结

CodeCalc 的统计不是“定时任务扫仓库”，而是由两个动作触发：

1. AI 工具修改代码时，触发 AI 事件记录
2. 开发者执行 `git commit` 时，触发归属结算与上报

---

## 一、AI 事件是怎么触发的

当 Claude/Cursor 这类工具写文件后，会调用客户端 hook。

当前项目中的入口是：

- `client/hooks/ai-post-edit.js`

触发时机：

- AI 工具执行完一次 Edit 或 Write
- hook 拿到工具输入输出
- 优先读取结构化 patch
- 如果没有结构化 patch，则比较旧文本和新文本，生成 patch
- 最终把 patch event 写入本地数据库 `events`

也就是说：

- AI 改代码时，不会立刻统计到页面
- 只是先记账

---

## 二、真正统计是在什么时候触发的

真正的归属统计是在 `git commit` 时触发的。

当前项目中的入口是：

- `client/hooks/git-commit-msg.js`

触发链路：

1. 开发者执行 `git commit`
2. git 触发 `commit-msg` hook
3. hook 读取 `git diff --cached --unified=3`
4. 解析出 staged patch
5. 从本地数据库读取未消费的 AI events
6. 用 staged patch 与 AI events 做匹配结算
7. 产出：
   - AI 行数
   - Human 行数
   - Unknown 行数
8. 把结果追加到 commit message
9. 写本地 `settlements`
10. 异步上报服务端

所以这个系统的统计触发核心就是：

- AI 改代码时记事件
- commit 时结算

---

## 三、没有 commit 会不会统计

不会。

只改代码、不提交，只会有本地 `events`，不会有最终统计结果，也不会出现在服务端页面。

原因：

- 归属是按 staged patch 结算的
- 没有 commit，就没有最终的提交边界

---

## 四、页面数据什么时候更新

服务端页面不是主动扫描仓库，而是被动接收客户端上报。

更新时机：

1. 用户 commit
2. 本地结算完成
3. 向 `serverUrl/api/upload` 发请求
4. 服务端落库
5. 页面刷新后看到新数据

---

## 五、安装后如何接入触发

需要两类接入：

### 1. Git Hook

必须装：

- `commit-msg`

作用：

- 触发结算
- 写 commit 统计摘要

### 2. AI Hook

建议装：

- Claude/Cursor 的 post-edit / post-write hook

作用：

- 把 AI 改动转成 patch event

如果没装 AI hook，会发生什么：

- commit 仍然会触发统计
- 但系统拿不到 AI 事件
- 最终大部分改动都会落到 Human 或 Unknown

所以：

- Git hook 决定“什么时候结算”
- AI hook 决定“有没有 AI 源数据”

---

## 六、当前可用的手动命令

为了方便调试，当前已经有这些命令：

1. `node ~/.codecalc/bin/codecalc.js status`
   - 查看本地 events 数量
   - 查看待上传数量
   - 查看当前配置与安装清单

2. `node ~/.codecalc/bin/codecalc.js settle-preview`
   - 手动对当前 staged diff 做一次结算预览
   - 不写 commit message
   - 只输出统计结果

3. `node ~/.codecalc/bin/codecalc.js retry-uploads`
   - 手动重试失败上传队列
