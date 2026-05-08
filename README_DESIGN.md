# CodeCalc 重构设计草案

## 目标

实现一个新的代码归属统计系统，重点解决以下问题：

- 更准确地区分 AI 编写代码与人工编写代码
- 支持打包分发给团队成员安装
- 将服务端上传地址和端口统一放到配置文件
- 提供统计查看页面
- 支持卸载

当前仓库 `codestat` 的核心问题是把归属简化成“某行文本是否出现在 AI 记录中”。这个模型会被重复行、部分暂存、格式化变更、merge/rebase 场景明显破坏。

本项目改为“基于变更事件的归属系统”。

## 总体架构

项目分为两个部分：

1. client
   - 安装到开发者机器
   - 接入 git hook
   - 记录 AI 编辑事件
   - 在 commit 时对 staged patch 做归属结算
   - 将 commit 汇总上报到 server

2. server
   - 接收客户端上报
   - 写入数据库
   - 提供查看统计的 Web 页面和 API

## 归属模型

### 核心原则

不再存储：

- `aiAdded: ["line1", "line2"]`
- `aiDeleted: ["line3"]`

改为存储编辑事件：

```json
{
  "id": "evt_001",
  "repoId": "repo_xxx",
  "branch": "feature/test",
  "filePath": "src/main.ts",
  "actor": "ai",
  "tool": "claude",
  "timestamp": 1710000000000,
  "patches": [
    {
      "oldStart": 10,
      "oldLines": 2,
      "newStart": 10,
      "newLines": 3,
      "lines": [" context", "-foo", "+bar", "+baz"]
    }
  ]
}
```

### 结算原则

commit 时：

1. 获取 `git diff --cached --unified=3`
2. 将 staged patch 解析成文件级 hunk
3. 读取本地未消费的 AI 事件
4. 用文件路径 + hunk 区间 + patch 内容做对齐
5. 能精确命中的部分记为 AI
6. staged 中未被 AI 事件覆盖的部分记为 Human
7. 对复杂冲突或无法精确对齐的部分记为 Unknown

### 为什么引入 Unknown

复杂场景下强行二分 AI/Human 会误报。Unknown 是保守选项，保证准确性优先。

## 本地存储设计

客户端使用 SQLite，不再使用 `pending.json + wal`。

### 表结构

#### events

- `id` TEXT PRIMARY KEY
- `repo_id` TEXT NOT NULL
- `branch` TEXT NOT NULL
- `file_path` TEXT NOT NULL
- `actor` TEXT NOT NULL
- `tool` TEXT NOT NULL
- `timestamp_ms` INTEGER NOT NULL
- `patch_json` TEXT NOT NULL
- `consumed_by_commit` TEXT DEFAULT ''

#### settlements

- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `repo_id` TEXT NOT NULL
- `branch` TEXT NOT NULL
- `commit_key` TEXT NOT NULL
- `commit_msg` TEXT NOT NULL
- `ai_added` INTEGER NOT NULL
- `ai_deleted` INTEGER NOT NULL
- `human_added` INTEGER NOT NULL
- `human_deleted` INTEGER NOT NULL
- `unknown_added` INTEGER NOT NULL
- `unknown_deleted` INTEGER NOT NULL
- `created_at` TEXT NOT NULL

#### uploads

- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `payload_json` TEXT NOT NULL
- `status` TEXT NOT NULL
- `retry_count` INTEGER NOT NULL DEFAULT 0
- `last_error` TEXT NOT NULL DEFAULT ''
- `created_at` TEXT NOT NULL
- `updated_at` TEXT NOT NULL

## Hook 设计

### AI Hook

支持 Claude/Cursor/其他工具，但统一落地为 patch event。

输入优先级：

1. 若工具本身能提供结构化 patch，则直接使用
2. 若只能提供 before/after 文本，则本地生成 patch

### Git Hook

使用 `commit-msg` 或 `pre-commit` + `commit-msg` 组合：

- `pre-commit`
  - 可做上传重试、环境检查
- `commit-msg`
  - 读取 staged patch
  - 进行归属结算
  - 追加统计摘要
  - 写本地 settlement
  - 异步上报 server

## 配置设计

统一使用：

- 仓库级：`.codecalc.json`
- 全局级：`~/.codecalc/config.json`

示例：

```json
{
  "serverUrl": "http://127.0.0.1:8090",
  "internalRepos": ["code.geesunn.com", "192.168.1.3"],
  "track": {
    "include": ["**"],
    "excludeMode": "append",
    "exclude": ["**/node_modules/**", "**/*.md"]
  },
  "attribution": {
    "whitespaceMode": "strict",
    "mergePolicy": "conservative",
    "allowUnknown": true
  }
}
```

### 配置优先级

1. 仓库根 `.codecalc.json`
2. 用户目录 `~/.codecalc/config.json`
3. 内置默认值

### track.exclude 语义

- `excludeMode: "append"`：默认值。按“内置默认 -> 全局配置 -> 仓库配置”逐层追加 `exclude`。
- `excludeMode: "replace"`：从声明这一层开始重置前面的 `exclude`，后续层再继续按自己的模式合并。

## 服务端设计

### 能力

- `POST /api/upload`
  - 接收客户端 commit 汇总
- `GET /api/stats/overview`
  - 返回总览数据
- `GET /api/stats/commits`
  - 返回提交列表
- `GET /`
  - 返回统计页面

### 存储

服务端也使用 SQLite，便于单机部署与备份。

表结构：

- `commit_stats`
- `raw_uploads`

## 页面设计

首页展示：

- 总提交数
- AI 新增/删除
- Human 新增/删除
- Unknown 新增/删除
- AI 占比
- 项目分布
- 最近提交列表

页面风格：

- 简洁管理后台
- 不依赖复杂前端框架
- 服务端直接输出 HTML + 小量原生 JS

## 打包与安装

客户端打包目标：

- 输出 `dist/client/`
- 包含：
  - `bin/codecalc`
  - `hooks/`
  - `install.sh`
  - `uninstall.sh`
  - `codecalc.example.json`

服务端打包目标：

- 输出 `dist/server/`
- 包含：
  - `bin/codecalc-server`
  - `config.example.json`
  - `run.sh`

### 安装流程

1. 用户执行 `install.sh`
2. 脚本复制客户端文件到 `~/.codecalc/`
3. 写入或更新 git hook
4. 生成默认配置文件

## 卸载思路

卸载脚本做以下事情：

1. 删除安装到 `~/.codecalc/` 的二进制和脚本
2. 恢复或移除 git hook 中插入的 codecalc 段
3. 删除本地 SQLite 数据和缓存
4. 保留或删除配置文件由参数决定

建议提供两种卸载模式：

- 标准卸载：保留配置和历史数据库
- 完全卸载：连配置与数据库一起删除

## 实施顺序

1. 先完成设计文档
2. 搭建项目结构
3. 实现共享配置模块
4. 实现 SQLite 存储
5. 实现 patch parser 和 attribution engine
6. 实现客户端 hook 与安装脚本
7. 实现服务端 API 与页面
8. 实现打包与卸载脚本

## 技术选型

建议：

- 语言：Node.js
- 数据库：SQLite
- 页面：服务端模板 + 原生 JS
- 打包：Shell + npm scripts

原因：

- 与现有脚本生态一致
- hook 开发成本低
- 分发简单
- SQLite 足够支撑这个场景

## 与旧方案的主要差异

- 旧方案按“文本集合”匹配
- 新方案按“patch 事件”结算
- 旧方案只有 AI/Human
- 新方案支持 AI/Human/Unknown
- 旧方案对 partial commit 不友好
- 新方案支持按事件片段消费
