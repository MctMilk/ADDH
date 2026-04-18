# AI Development Department HQ

这是一个给**非技术负责人**使用的本地“AI 开发部指挥部”。

你只需要关心四件事：
1. 现在在做什么
2. 卡在哪里
3. 哪些事情需要你拍板
4. 这一轮能不能交付

## 你怎么用

1. **当前默认入口**：本地 dashboard，打开 `http://127.0.0.1:4173/dashboard/index.html`
2. 如需纯静态查看，也可直接打开 `dashboard\index.html`
3. 绝味上的 `:8848` 云端控制面目前降级为**归档/备用入口**，不要作为默认发布入口
4. 看 4 个区域：
   - **项目总览**：当前项目进度
   - **待审批**：只有必须你决定的事项
   - **风险与阻塞**：为什么现在不能往前走
   - **智能体状态**：谁在工作、谁待接入、谁等待输入
5. 给任务时，只要说明：
   - 任务目标
   - 优先级
   - 截止节点（如果有）
   - 验收标准（你希望看到什么结果）

## 目录说明

- `dashboard\`：本地网页看板
- `hub\`：任务、状态、智能体注册、适配器配置、路由与审计
- `library\`：资料上传、分类管理与检索
- `playbooks\`：流程规则、审核门、协作制度

## 任务入口

如果你想用固定格式提任务，可以参考：
- `hub\task-template.json`

但你也可以直接在聊天里用自然语言给我任务，我会替你转成 Hub 任务。

## Hub 现在已经具备什么

除了看板之外，Hub 现在还包含：
- **统一消息格式**：`hub\message-envelope.schema.json`
- **任务路由图**：`hub\routing-map.json`
- **分阶段移交合同**：`hub\handoff-contracts.json`
- **运行中的任务池**：`hub\tasks.json`
- **审批队列**：`hub\approvals.json`
- **审计日志**：`hub\audit-log.json`

这意味着后续不论是 Copilot CLI、Claude Code、OpenClaw 还是 Hermes，都可以按同一套“收任务、报状态、回结果”的协议接入。

## 新增的 3 个组件

- **日志看板**：`dashboard\logs.html`
  - 可按类别、角色、阶段、关键词过滤
  - 可导出当前筛选后的日志
- **任务详细流程图**：已在 `dashboard\index.html` 作为可折叠二级面板加入
- **资料库**：`library\index.html`
  - 可上传文件
  - 可按项目、文件类型、使用目的分类
  - 可搜索、下载、删除、导出资料目录

## 如果你不知道怎么给我云端连接信息

直接看：
- `playbooks\connection-discovery-guide.md`

它是专门写给**非技术负责人**的，按飞书 / 网页 / 脚本三种入口教你怎么把可用信息交给我。

如果你想理解**飞书是怎么触发智能体的**，直接看：
- `playbooks\feishu-trigger-architecture.md`

## 当前接入策略

- **Copilot CLI**：本地总调度与架构/QA 负责人
- **Claude Code**：本地编码执行
- **OpenClaw / Hermes Agent**：云端执行与研究代理，建议走**Hub 统一接口**
- **Feishu**：只做通知和兜底通道，不作为系统主总线

## Mailbox（离线消息）

- **存储文件**：`hub\mailbox.json`
- **签收机制**：每条消息按 `messageReceipts` 分别记录到每个目标 Agent / 客户端
- **Dashboard 行为**：
  - 启动时补收未签收消息
  - 在线期间每 5 分钟轮询一次
- **Agent 启动补收脚本**：`hub\runtime\poll-mailbox.ps1`
  - 推荐：`.\hub\runtime\poll-mailbox.ps1 -AgentId copilot-cli -MailboxUrl http://127.0.0.1:4173 -Mode startup`
  - 如果环境变量仍指向云端，脚本会在云端不可达时自动回退到本地 `4173`
  - 只有在你明确要检查旧云端镜像时，才手动传 `http://100.67.156.27:8848`

### 推荐投递格式

- `@CoC 修复 dashboard 最近动态不更新的问题`
- `[P1] @Dashboard #mailbox Mailbox 签收机制已接通`
- `@全部 #broadcast 今晚先不要动审批流`

### 当前 Mailbox API

- `POST /api/mailbox/messages`
- `GET /api/mailbox/poll?agent=...&cursor=...`
- `POST /api/mailbox/ack`
- `GET /api/mailbox/unread-count?agent=...`
- `GET /api/mailbox/overview`

## 为什么不直接让所有 Agent 相互对话

因为那样会出现：
- 状态不同步
- 无法追责
- 你看不懂过程
- 出错后无法定位责任链

所以这里采用：
- **Hub 统一收发任务**
- **看板统一展示状态**
- **审核门统一判断能否进入下一阶段**

## 云端控制面部署（绝味）

> 当前作为**归档/备用镜像**保留，不再作为默认主控制面。

- **部署方式**：`docker-compose.cloud.yml`
- **容器入口**：`Dockerfile`
- **对外端口**：`8848`
- **监听地址**：通过 `HQ_DASHBOARD_HOST` 配置，云端使用 `0.0.0.0`
- **环境变量模板**：`.env.cloud.example`
- **一键部署脚本**：`hub\runtime\deploy-cloud-dashboard.ps1`

推荐架构：

- **CoC / ClC 本机**：运行本地 Dashboard / Mailbox / Hub 状态写入
- **绝味**：保留云端归档镜像，必要时人工核对
- **云吞**：作为即时异地备份位置

## Hub 备份

- **即时本地快照**：`hub\runtime\backup-hub-state.js`
- **手动备份入口**：`node hub\runtime\run-hub-backup.js --reason manual`
- **默认快照目录**：`hub\_backups\`
- **远程异地备份**：通过以下环境变量开启并推送到云吞：
  - `HQ_BACKUP_REMOTE_HOST`
  - `HQ_BACKUP_REMOTE_USER`
  - `HQ_BACKUP_REMOTE_DIR`
  - `HQ_BACKUP_SSH_KEY`

当前备份策略：

- 每次 Hub 状态写入后立即生成快照
- 若配置了远程备份目标，则立即同步到云吞
- 保留最近 `HQ_BACKUP_RETENTION` 份快照

## 让它进入“几乎全自动”还差什么

当前骨架已经搭好，但要真正打通外部 Agent，还需要你后续提供：
- OpenClaw 的实际调用地址或网关
- Hermes Agent 的实际调用地址或网关
- Claude Code 的本地启动命令（如果与你当前默认命令不同）
- 如需自动通知，Feishu 机器人 webhook

这些配置都预留在 `hub\config.example.json` 中。
