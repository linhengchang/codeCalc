# CodeCalc 数据库设计

## 总结

CodeCalc 需要落数据库，而且是两层数据库：

1. 客户端本地数据库
   - 记录 AI 编辑事件
   - 记录本地结算结果
   - 记录待上传任务

2. 服务端数据库
   - 记录客户端上报的原始 payload
   - 记录可查询的 commit 统计结果

当前实现使用 SQLite，原因：

- 安装简单
- 不依赖额外服务
- 对个人开发机和小型统计服务足够
- 方便打包和分发

---

## 一、客户端本地数据库

默认路径：

- `~/.codecalc/data/codecalc.db`

用途：

- 在 AI hook 触发时记录 patch 事件
- 在 commit 时读取未消费事件做归属结算
- 在上传失败时写入本地待重试队列

### 1. `events`

用途：

- 存储 AI 编辑事件
- 最核心的归属源数据表

字段：

| 字段名 | 类型 | 含义 |
| --- | --- | --- |
| `id` | `TEXT PRIMARY KEY` | 事件 ID，UUID |
| `repo_id` | `TEXT NOT NULL` | 仓库唯一标识 |
| `branch` | `TEXT NOT NULL` | 分支名 |
| `file_path` | `TEXT NOT NULL` | 仓库内相对路径 |
| `actor` | `TEXT NOT NULL` | 目前主要是 `ai`，后续可扩 `human/system` |
| `tool` | `TEXT NOT NULL` | 来源工具，如 `claude`、`cursor` |
| `timestamp_ms` | `INTEGER NOT NULL` | 事件发生时间 |
| `patch_json` | `TEXT NOT NULL` | patch 数组，JSON 字符串 |
| `consumed_by_commit` | `TEXT NOT NULL DEFAULT ''` | 被哪个 commit 结算消费 |

设计原因：

- `patch_json` 保留结构化 patch，而不是只存行文本
- `consumed_by_commit` 用于标识事件是否已经参与过结算

### 2. `settlements`

用途：

- 存储本地 commit 结算结果
- 方便调试和审计

字段：

| 字段名 | 类型 | 含义 |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | 自增主键 |
| `repo_id` | `TEXT NOT NULL` | 仓库 ID |
| `branch` | `TEXT NOT NULL` | 分支名 |
| `commit_key` | `TEXT NOT NULL` | 本次结算的唯一键 |
| `commit_msg` | `TEXT NOT NULL` | commit message |
| `ai_added` | `INTEGER NOT NULL` | AI 新增行数 |
| `ai_deleted` | `INTEGER NOT NULL` | AI 删除行数 |
| `human_added` | `INTEGER NOT NULL` | Human 新增行数 |
| `human_deleted` | `INTEGER NOT NULL` | Human 删除行数 |
| `unknown_added` | `INTEGER NOT NULL` | Unknown 新增行数 |
| `unknown_deleted` | `INTEGER NOT NULL` | Unknown 删除行数 |
| `created_at` | `TEXT NOT NULL` | 结算时间 |

### 3. `uploads`

用途：

- 本地上传失败重试队列

字段：

| 字段名 | 类型 | 含义 |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | 自增主键 |
| `payload_json` | `TEXT NOT NULL` | 要上传的 JSON payload |
| `status` | `TEXT NOT NULL` | 当前状态，如 `pending` |
| `retry_count` | `INTEGER NOT NULL DEFAULT 0` | 已重试次数 |
| `last_error` | `TEXT NOT NULL DEFAULT ''` | 最近一次错误 |
| `created_at` | `TEXT NOT NULL` | 创建时间 |
| `updated_at` | `TEXT NOT NULL` | 更新时间 |

---

## 二、服务端数据库

默认路径：

- 服务端配置里的 `dataDir/server.db`

用途：

- 存储所有客户端上报
- 支撑统计页面和 API

### 1. `raw_uploads`

用途：

- 存储原始上报 payload
- 用于审计和问题排查

字段：

| 字段名 | 类型 | 含义 |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | 自增主键 |
| `payload_json` | `TEXT NOT NULL` | 原始上传内容 |
| `received_at` | `TEXT NOT NULL` | 接收时间 |

### 2. `commit_stats`

用途：

- 服务端统计页面读取的主表

字段：

| 字段名 | 类型 | 含义 |
| --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | 自增主键 |
| `commit_key` | `TEXT NOT NULL` | 客户端生成的唯一键 |
| `author` | `TEXT NOT NULL` | 提交人 |
| `author_email` | `TEXT NOT NULL` | 提交人邮箱 |
| `project_name` | `TEXT NOT NULL` | 项目名 |
| `repo_id` | `TEXT NOT NULL` | 仓库 ID |
| `branch` | `TEXT NOT NULL` | 分支名 |
| `commit_msg` | `TEXT NOT NULL` | 提交说明 |
| `ai_added` | `INTEGER NOT NULL` | AI 新增 |
| `ai_deleted` | `INTEGER NOT NULL` | AI 删除 |
| `human_added` | `INTEGER NOT NULL` | Human 新增 |
| `human_deleted` | `INTEGER NOT NULL` | Human 删除 |
| `unknown_added` | `INTEGER NOT NULL` | Unknown 新增 |
| `unknown_deleted` | `INTEGER NOT NULL` | Unknown 删除 |
| `ai_percent` | `REAL NOT NULL` | AI 占比 |
| `created_at` | `TEXT NOT NULL` | 客户端结算时间 |

---

## 三、后续建议补充的字段

当前第一版已经能工作，但如果你要真正长期用，我建议下一步补这些字段：

### 客户端 `events`

- `source_session_id`
- `source_tool_use_id`
- `base_head`
- `worktree_hash`
- `event_type`

### 客户端 `settlements`

- `staged_diff_hash`
- `matched_event_count`
- `unmatched_hunk_count`
- `settlement_version`

### 服务端 `commit_stats`

- `client_version`
- `hostname`
- `ip`
- `settlement_version`

---

## 四、为什么一定要落库

如果不落库，只靠内存或单个 JSON 文件，会有几个问题：

1. AI 事件会丢
2. partial commit 无法做消费追踪
3. 上传失败无法重试
4. 页面统计无法查询
5. 出问题时无法审计

所以这个系统必须落数据库。
