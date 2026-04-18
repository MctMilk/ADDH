# OpenClaw Research 接入说明

## 角色定位

OpenClaw Research 是这套体系里的**云端研究员**，负责：
- 找资料
- 整理参考案例
- 提炼结论
- 为 Claude Code 和 Copilot CLI 提供设计输入

## 为什么它排第二

因为在 Claude Code 之后接它，最容易形成第一条完整主链：

**你给任务 → OpenClaw Research 补研究 → Copilot CLI 做方案 → Claude Code 做实现**

## 现在系统里已经准备好的文件

- 正式适配器：`hub\\adapters\\openclaw-research.json`
- 输入样例：`hub\\runtime\\openclaw-research-task.sample.json`
- 输出样例：`hub\\runtime\\openclaw-research-result.sample.json`
- 总配置入口：`hub\\config.active.json`

## 当前状态

已完成：
- 路由
- 适配器
- 输入输出样例
- 看板角色挂载
- 已记录服务器别名：`绝味小龙虾`
- 已记录服务器主机名：`vm-0-7-ubuntu`
- 已记录当前触发方式：飞书
- 已记录潜在直连方式：Tailscale + SSH
- 已确认 SSH 登录用户：`ubuntu`
- 已记录私钥路径：`E:\UserData\Milk\Downloads\ForCopilot.pem`

未完成：
- 如需 HTTP 直连，则还缺真实 endpoint / token

## 最短接入步骤

1. 通过 Tailscale 尝试直连 `vm-0-7-ubuntu`
2. 直连通了以后，再决定是否还需要 HTTP endpoint
3. 跑通后再接 Hermes

## 接入完成的判断标准

只要这 3 件事成立，就算接入成功：

1. Hub 能通过 SSH 或 HTTP 把研究任务发给 OpenClaw Research
2. OpenClaw Research 能回传结构化研究结果
3. 研究结果能被 Copilot CLI / Claude Code 消费
