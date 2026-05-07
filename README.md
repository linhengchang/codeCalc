# CodeCalc

CodeCalc 是一个基于 patch 事件的代码归属统计工具。

它不通过“猜代码长得像 AI 还是像人”来判断归属，而是记录 AI 工具实际产生的编辑事件，并在 commit 时把 staged patch 与这些事件对齐结算，输出：

- AI 新增 / 删除
- Human 新增 / 删除
- Unknown 新增 / 删除

## 目录结构

- `README_DESIGN.md`：设计文档
- `client/`：客户端、hook、安装脚本
- `server/`：接收上报与统计页面
- `config/`：示例配置
- `docs/`：数据库设计、触发链路、schema

## 快速开始

1. 启动服务端：`node server/bin/codecalc-server.js --config ./config/server.example.json`
2. 给员工分发客户端安装包
3. 员工执行：`bash install.sh --server http://your-server:8090`
4. 员工在仓库内提交代码，自动触发统计
5. 打开服务端页面查看结果

示例：

```bash
cd /path/to/repo
bash /path/to/codecalc/client/install.sh --server http://127.0.0.1:8090
node ~/.codecalc/bin/codecalc.js status
```

## 企业安装

企业版安装/卸载和分发说明见：

- `docs/ENTERPRISE_INSTALL.md`

安装脚本支持：

- `--server URL`
- `--repo PATH`
- `--force`
- `--no-ai-hooks`

Windows 安装脚本：

- `client/install.ps1`
- `client/uninstall.ps1`

卸载脚本支持：

- `--repo PATH`
- `--purge`

## 常用命令

查看状态：

```bash
node ~/.codecalc/bin/codecalc.js status
```

预览当前 staged 结算结果：

```bash
node ~/.codecalc/bin/codecalc.js settle-preview
```

重试失败上传：

```bash
node ~/.codecalc/bin/codecalc.js retry-uploads
```

客户端标准安装：

```bash
bash client/install.sh --server http://127.0.0.1:8090
```

客户端标准卸载：

```bash
bash client/uninstall.sh
```

客户端完全卸载：

```bash
bash client/uninstall.sh --purge
```

## 服务端启动

```bash
node server/bin/codecalc-server.js --config ./config/server.example.json
```

## 打包分发

```bash
sh build.sh
```

理论上会产出：

- `dist/client`
- `dist/server`
- `dist/codecalc-client.tar.gz`
- `dist/codecalc-server.tar.gz`

说明：

- 当前会受本地文件系统权限影响
- 在正常可写环境下可生成分发目录

## 数据库

CodeCalc 会落两层 SQLite 数据库：

- 客户端本地库：`~/.codecalc/data/codecalc.db`
- 服务端统计库：`<server dataDir>/server.db`

详细表设计见：

- `docs/DATABASE_DESIGN.md`
- `docs/client-schema.sql`
- `docs/server-schema.sql`

## 统计是怎么触发的

不是定时扫描，而是事件驱动：

1. AI 工具修改代码时，`client/hooks/ai-post-edit.js` 记录 patch event
2. 执行 `git commit` 时，`client/hooks/git-commit-msg.js` 对 staged diff 做结算
3. 结算结果写本地数据库并上报服务端

完整说明见：

- `docs/TRIGGER_FLOW.md`
