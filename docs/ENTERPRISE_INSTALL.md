# CodeCalc 企业安装与卸载说明

## 一、推荐分发方式

推荐给员工发客户端安装包，不直接发源码目录。

建议交付物：

- `codecalc-client.tar.gz`
- `codecalc-server.tar.gz`

压缩包内容至少应包含：

- `install.sh`
- `uninstall.sh`
- `bin/`
- `hooks/`
- `lib/`
- `config/codecalc.example.json`

服务端由管理员单独部署，员工不需要自己启动服务端。

---

## 二、一键安装

推荐命令：

```bash
bash install.sh --server http://your-server:8090
```

如果需要给某个指定仓库安装 hook：

```bash
bash install.sh --server http://your-server:8090 --repo /path/to/repo
```

如果你只想安装 git hook，不改 Claude/Cursor 全局配置：

```bash
bash install.sh --server http://your-server:8090 --no-ai-hooks
```

安装脚本会做这些事情：

1. 复制客户端文件到 `~/.codecalc/`
2. 创建或更新 `~/.codecalc/config.json`
3. 将 `serverUrl` 写入配置文件
4. 在目标仓库的 `.git/hooks/commit-msg` 中注入 CodeCalc hook block
5. 记录安装清单到 `~/.codecalc/install-manifest.json`
6. 检查 `node` 与 `sqlite3` 依赖
7. 如果复制阶段失败，按回滚清单删除已安装文件
8. 默认接入 Claude、Cursor、Codex 的全局 AI post-edit hook 配置

---

## 三、安装清单

安装清单文件：

- `~/.codecalc/install-manifest.json`

作用：

- 记录安装过哪些仓库
- 记录哪些 hook 文件被修改过
- 卸载时根据清单反向清理

这是企业版安装/卸载必须有的文件。

---

## 四、状态检查

安装后建议员工执行：

```bash
node ~/.codecalc/bin/codecalc.js status
```

可以看到：

- 当前仓库
- 当前分支
- 本地数据库路径
- 已登记安装仓库数
- 待结算 AI 事件数
- 待上传任务数

如果要手动重试失败上传：

```bash
node ~/.codecalc/bin/codecalc.js retry-uploads
```

---

## 五、统计触发

统计不是后台定时跑，而是以下动作触发：

1. AI 修改代码后，记录 patch event
2. 员工执行 `git commit`
3. `commit-msg` hook 自动结算并上传

如果没 commit，不会产生最终统计。

---

## 六、标准卸载

如果员工只是暂时不用，执行：

```bash
bash uninstall.sh
```

效果：

- 清理所有登记仓库中的 CodeCalc hook block
- 删除 `~/.codecalc/bin`
- 删除 `~/.codecalc/hooks`
- 删除 `~/.codecalc/lib`
- 删除安装清单
- 保留配置文件和本地数据库

适合：

- 后续还会重装
- 想保留历史数据

---

## 七、完全卸载

如果员工要彻底清理，执行：

```bash
bash uninstall.sh --purge
```

效果：

- 做完标准卸载
- 再删除整个 `~/.codecalc/`

也就是连下面这些一起删掉：

- `config.json`
- `data/codecalc.db`
- `install-manifest.json`

适合：

- 离职
- 机器交接
- 不再使用 CodeCalc

---

## 八、按仓库卸载

如果只想让某个仓库停用：

```bash
bash uninstall.sh --repo /path/to/repo
```

效果：

- 只删除该仓库 `.git/hooks/commit-msg` 里的 CodeCalc block
- 不影响其他仓库
- 不删除 `~/.codecalc/`

---

## 九、AI 工具接入

安装器当前会尝试接入：

- Claude：`~/.claude/settings.json`
- Cursor：`~/.cursor/hooks.json`
- Codex：`~/.codex/config.toml`

目的都是在 AI 编辑完成后的 hook 阶段调用：

- `node ~/.codecalc/hooks/ai-post-edit.js`

---

## 十、重要限制

当前版本已经接近可企业分发，但仍有这些待补项：

1. Claude/Cursor/Codex 全局 hook 已支持基础自动接入，但还没覆盖更多 AI 工具
2. 目前只做了客户端文件复制阶段的基础回滚
3. 已支持手动和 commit 成功后的上传失败重试，但还没有后台守护进程模式
4. partial commit 已支持基础片段级消费，但还没有完整的上下文级归属模型
5. 还没有给 `commit-msg` 之外的 git hook 做多模式接入

如果要作为正式公司级工具大规模铺开，这几项应该继续补。
