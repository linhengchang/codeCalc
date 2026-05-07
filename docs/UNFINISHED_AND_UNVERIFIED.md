# CodeCalc 未完成与未验证项清单

## 一、目的

这个文档专门记录：

1. 当前还没做完的功能
2. 已经写了代码但还没有充分验证的部分
3. 后续优化建议的优先级

适合在新对话里作为续做清单继续推进。

---

## 二、已实现但未充分验证

### 1. Windows 安装/卸载脚本

现状：

- 已有 `client/install.ps1`
- 已有 `client/uninstall.ps1`

问题：

- 当前环境没有 `pwsh`
- 没有做真实 Windows 执行验证

风险：

- 路径转义
- hook 文件写入格式
- Claude 配置兼容性

建议验证：

1. 在真实 Windows 上运行 `install.ps1`
2. 验证 `.git/hooks/commit-msg` 是否可用
3. 验证 `settings.json` 是否被正确更新
4. 再运行 `uninstall.ps1` 验证能否回滚

### 2. Claude / Cursor / Codex 全局 hook 接入

现状：

- Claude：`~/.claude/settings.json`
- Cursor：`~/.cursor/hooks.json`
- Codex：`~/.codex/config.toml`

问题：

- 不同版本客户端的配置结构可能不同
- 当前实现是基础自动接入，不是版本兼容矩阵

风险：

- 配置格式不匹配
- 与用户已有 hooks 冲突
- 卸载时清理不完整

建议验证：

1. 在真实 Claude 环境编辑文件，看 `ai-post-edit.js` 是否被调用
2. 在真实 Cursor 环境验证 `hooks.json`
3. 在真实 Codex 环境验证 `config.toml`
4. 卸载后检查三者配置是否恢复干净

### 3. 打包产物

现状：

- `client/build.sh` 里已经写入 `tar -czf`
- 目标产物：
  - `dist/codecalc-client.tar.gz`
  - `dist/codecalc-server.tar.gz`

问题：

- 当前受沙箱写权限限制，未实际生成 tar.gz 验证

建议验证：

1. 在正常可写环境运行 `bash build.sh`
2. 检查 `dist/` 结构
3. 直接拿 `codecalc-client.tar.gz` 解压安装一次

---

## 三、功能上还没做完的

### 1. partial commit 还是基础版

现状：

- 已支持基础片段级消费
- 如果 staged hunk 整块匹配不到，就按 `+/-` 行内容计数做部分消费

没做完的点：

- 还没有上下文窗口级消费
- 还没有更稳的重复行定位
- 还没有跨 hunk 的归属追踪

影响：

- 比旧项目强，但还不算最终版

下一步建议：

1. 给 patch 增加上下文窗口特征
2. 在部分消费时优先按上下文定位
3. 对重复行引入 occurrence index 或局部 anchor

### 2. 安装失败回滚不完整

现状：

- 已支持客户端文件复制阶段的基础回滚

没做完的点：

- 未覆盖外部配置文件修改回滚
- 未覆盖 hook 注入失败后的完整恢复

影响：

- 安装过程中如果在“修改外部配置”后失败，可能留下半安装状态

下一步建议：

1. 对 `.git/hooks/commit-msg` 做备份
2. 对 `.claude/settings.json` / `.cursor/hooks.json` / `.codex/config.toml` 做备份
3. 安装失败时恢复备份

### 3. 上传失败重试还没有后台模式

现状：

- commit 成功后会顺带重试
- 也支持手动执行 `retry-uploads`

没做完的点：

- 还没有定时重试 worker
- 还没有退避策略
- 还没有最大重试上限处理

下一步建议：

1. 增加 retry backoff
2. 增加 dead-letter 状态
3. 增加后台重试命令

### 4. 服务端能力还比较薄

现状：

- 能收数据
- 能落库
- 能展示基础页面

没做完的点：

- 登录
- 权限控制
- 组织/项目隔离
- 更完整的筛选与聚合
- 审计页

这部分如果要企业内正式推广，是必须补的。

---

## 四、明确的代码问题 / 风险点

### 1. `client/build.sh` 的包装脚本还在用 `sh`

当前文件：

- `client/build.sh`

问题：

- `install-client.sh` / `uninstall-client.sh` 里仍然调用 `sh`
- 但主脚本现在要求 `bash`

建议：

- 统一改成 `bash "$DIR/install.sh"` / `bash "$DIR/uninstall.sh"`

### 2. Windows 脚本目前只接入了 Claude，没有接入 Cursor/Codex

当前文件：

- `client/install.ps1`
- `client/uninstall.ps1`

问题：

- 与 macOS/Linux 版本功能不一致

建议：

- 在 PowerShell 里同步补 Cursor / Codex 配置接入和清理

### 3. `client/install.ps1` 没有安装清单

问题：

- Windows 脚本还没写 `install-manifest.json`
- 卸载逻辑也没有完整复用 manifest

建议：

- 与 Bash 版统一

### 4. `client/build.sh` 打包顺序依赖 `dist/server`

问题：

- `client/build.sh` 自己打 `codecalc-server.tar.gz`
- 但它默认假定 `dist/server` 已经存在

建议：

- 让根 `build.sh` 统一打 tar.gz
- 或让 `client/build.sh` 只打 client 包

---

## 五、后续优化优先级

### P0

1. 修 `client/build.sh` 中包装脚本用 `sh` 的问题
2. 补 Windows 脚本的 manifest 和 Cursor/Codex 支持
3. 验证真实 Claude / Cursor / Codex hook 接入

### P1

1. 升级 partial commit 到上下文级消费
2. 完善安装失败回滚
3. 完善上传失败重试策略

### P2

1. 服务端登录与权限
2. 更完整的统计页面
3. 多组织 / 多项目隔离
