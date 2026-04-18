window.HQ_STATE = {
  "meta": {
    "title": "AI Development Department HQ",
    "owner": "MCTMilk",
    "lastUpdated": "2026-04-18 19:07:19",
    "overallHealth": "4 Agent 全部已连通",
    "operatingMode": "SSH 直调（可升级为近全自动）",
    "tickerItems": [
      {
        "text": "【✉ 离】ClC 🐘（Claude Code） 已签收离线消息：dashboard-finish-handoff",
        "eventId": "evt-1776510439850-qpw8q9",
        "taskId": "msg-1776510279911-bftjjz",
        "actor": "claude-code",
        "stage": "done",
        "timestamp": "2026-04-18 19:07:19"
      },
      {
        "text": "【✉ 离】CoC 🤖（CoC） -> ClC 🐘（Claude Code）：dashboard-finish-handoff 已入箱",
        "eventId": "evt-1776510279911-kd8vl5",
        "taskId": "msg-1776510279911-bftjjz",
        "actor": "openclaw-research",
        "stage": "message",
        "timestamp": "2026-04-18 19:04:39"
      },
      {
        "text": "【✉ 离】黑马 🐎（Hermes Agent） 已签收离线消息：mailbox-auto-watch",
        "eventId": "evt-1776510262807-5j568t",
        "taskId": "msg-1776510137975-y0ynrw",
        "actor": "hermes-agent",
        "stage": "done",
        "timestamp": "2026-04-18 19:04:22"
      },
      {
        "text": "【✉ 离】CoC 🤖（Copilot CLI） 已签收离线消息：mailbox-auto-watch",
        "eventId": "evt-1776510230667-lsjru9",
        "taskId": "msg-1776510137975-y0ynrw",
        "actor": "copilot-cli",
        "stage": "done",
        "timestamp": "2026-04-18 19:03:50"
      },
      {
        "text": "【✉ 离】云吞 🦐（OpenClaw Ops） 已签收离线消息：mailbox-auto-watch",
        "eventId": "evt-1776510230230-hgd5xe",
        "taskId": "msg-1776510137975-y0ynrw",
        "actor": "openclaw-ops",
        "stage": "done",
        "timestamp": "2026-04-18 19:03:50"
      },
      {
        "text": "【✉ 离】vsc 💻（VS Code） 已签收离线消息：mailbox-auto-watch",
        "eventId": "evt-1776510140630-tc34su",
        "taskId": "msg-1776510137975-y0ynrw",
        "actor": "vscode",
        "stage": "done",
        "timestamp": "2026-04-18 19:02:20"
      }
    ]
  },
  "portfolio": {
    "activeProjects": 3,
    "waitingApprovals": 3,
    "blockedItems": 0,
    "completedMilestones": 12,
    "nextMajorGoal": "4 Agent 全部就绪，分配真实跨 Agent 协作任务"
  },
  "milestones": [
    {
      "name": "建立指挥部看板",
      "status": "已完成",
      "note": "已提供本地网页看板，可直接查看项目状态。"
    },
    {
      "name": "建立中心 Hub",
      "status": "已完成",
      "note": "已提供统一状态、任务、审计和适配器配置骨架。"
    },
    {
      "name": "建立消息与路由合同",
      "status": "已完成",
      "note": "已提供统一消息结构、任务路由图、审批队列和审计日志。"
    },
    {
      "name": "补充支持组件",
      "status": "已完成",
      "note": "已提供日志看板、可折叠任务流程图和资料库页面。"
    },
    {
      "name": "接入 Claude Code（ClC）",
      "status": "已完成",
      "note": "已确认本机命令为 claude，并生成 active 配置与正式适配器。"
    },
    {
      "name": "接入 OpenClaw Research（绝味）",
      "status": "已完成",
      "note": "SSH Tailscale 直连已验证，Agent 已响应身份确认，dispatch-openclaw.ps1 已就绪。"
    },
    {
      "name": "跑通首个完整调度链",
      "status": "已完成",
      "note": "汇率计算器任务：绝味调研 API，CoC 编码，完整多 Agent 协作链路已验证。"
    },
    {
      "name": "接入 云吞 / 黑马",
      "status": "已完成",
      "note": "云吞与黑马均已通过 SSH 直连与调度脚本验证。"
    }
  ],
  "approvals": [
    {
      "approvalId": "approval-001",
      "taskId": "hq-next-001",
      "title": "确认首个正式开发任务",
      "owner": "MCTMilk",
      "reason": "系统已具备可执行流程，需要真实业务任务进入运行。",
      "urgency": "高",
      "status": "已批准"
    },
    {
      "approvalId": "approval-002",
      "taskId": "hq-next-002",
      "title": "确认 OpenClaw / Hermes 的正式接入方式",
      "owner": "MCTMilk",
      "reason": "Hub 已准备好统一接口，等待确定是直连 HTTP 还是经网关转发。",
      "urgency": "中",
      "status": "已批准"
    },
    {
      "approvalId": "approval-1776161286256",
      "taskId": "draft-1776161286256",
      "title": "确认推进：落地自动任务路由调度器",
      "owner": "MCTMilk",
      "reason": "让系统按 routing-map 自动拆解任务并推进 research、implementation、review、approval 的完整链路。",
      "urgency": "P0",
      "status": "已批准"
    }
  ],
  "priorityRoadmap": [
    {
      "priority": "P0",
      "title": "统一单一状态源",
      "note": "把 tasks、approvals、audit-log、state 的职责重新收束，避免看板与真实执行状态分叉。"
    },
    {
      "priority": "P0",
      "title": "落地自动任务路由调度器",
      "note": "让系统按 routing-map 自动拆解任务并推进 research、implementation、review、approval 的完整链路。"
    },
    {
      "priority": "P1",
      "title": "补齐审批动作闭环",
      "note": "不仅要展示审批项，还要让批准、驳回和延期真正改变任务流转状态。"
    },
    {
      "priority": "P1",
      "title": "让 Agent 卡片完全任务驱动",
      "note": "当前、下一步、忙闲状态从 tasks.json 实时推导，不再依赖默认文案。"
    },
    {
      "priority": "P2",
      "title": "接入发布与通知动作",
      "note": "把发布门、回滚信息和 Feishu/Webhook 通知真正接到流程里。"
    },
    {
      "priority": "P3",
      "title": "升级资料库为共享存储",
      "note": "把现在的本地资料库升级为可共享、可同步的团队资料中心。"
    }
  ],
  "workflow": {
    "stages": [
      {
        "name": "任务入口",
        "owner": "MCTMilk + CoC",
        "status": "已就绪",
        "note": "你只要说目标、优先级和验收标准，系统就会转成结构化任务。"
      },
      {
        "name": "方案设计",
        "owner": "CoC",
        "status": "已就绪",
        "note": "系统会拆任务、定路线、选执行 Agent，并准备审核门。"
      },
      {
        "name": "执行开发",
        "owner": "ClC / 绝味",
        "status": "已就绪",
        "note": "ClC 本机命令已确认；绝味已通过 SSH Tailscale 直连验证，可接收任务。"
      },
      {
        "name": "验证审核",
        "owner": "CoC",
        "status": "已就绪",
        "note": "先自检，再验收，再过独立审核门，不会直接跳阶段。"
      },
      {
        "name": "审批发布",
        "owner": "MCTMilk",
        "status": "待任务",
        "note": "只有重要变化和上线节点才会进入待审批。"
      }
    ]
  },
  "risks": [
    {
      "level": "低",
      "title": "多 Agent 自动回写尚未完全接通",
      "impact": "当前调度链已能覆盖 CoC / ClC / 绝味 / 云吞 / 黑马，但状态同步仍以中心文件为主。",
      "action": "后续让各 Agent 执行后自动回写 Hub 状态，减少人工同步。"
    },
    {
      "level": "低",
      "title": "当前看板数据为中心状态文件驱动",
      "impact": "自动刷新依赖后续适配器写回状态。",
      "action": "接入适配器后，让各 Agent 回写 Hub 状态。"
    },
    {
      "level": "低",
      "title": "资料库暂为本地浏览器库",
      "impact": "上传资料后会按项目、类型、用途存入本地资料库，可继续扩展为共享存储。",
      "action": "如后续需要团队共享，再把资料库存储切到网盘、NAS 或对象存储。"
    }
  ],
  "agents": [
    {
      "id": "copilot-cli",
      "name": "CoC 🤖（Copilot CLI）",
      "role": "总调度 / 架构师 / QA 负责人",
      "type": "本地总控",
      "location": "本地",
      "defaultStatus": "可用",
      "status": "可用",
      "channel": "CLI",
      "capabilityEmoji": "🧠",
      "defaultCurrentTask": "维护指挥部看板、任务流和质量门。",
      "defaultNextTask": "接收你的正式任务并驱动流程。",
      "strength": "任务拆解、架构、审查、测试判定、流程推进",
      "currentTask": "空闲（最近完成：四 Agent 通关文牒协作）",
      "nextTask": "接收你的正式任务并驱动流程。",
      "lastSummary": "发起通关文牒协作并负责总收口。"
    },
    {
      "id": "claude-code",
      "name": "ClC 🐘（Claude Code）",
      "role": "主力编码执行",
      "type": "本地执行",
      "location": "本地",
      "defaultStatus": "已就绪",
      "status": "已就绪",
      "channel": "CLI",
      "capabilityEmoji": "🛠️",
      "defaultCurrentTask": "保持待命，接收 CoC 下发的编码与修复任务。",
      "defaultNextTask": "下一个本地实现、重构或调试任务。",
      "strength": "本地代码实现、重构、调试",
      "currentTask": "空闲（最近完成：四 Agent 通关文牒协作）",
      "nextTask": "下一个本地实现、重构或调试任务。",
      "lastSummary": "我负责本地实现。"
    },
    {
      "id": "openclaw-research",
      "name": "绝味 🦞（OpenClaw Research）",
      "role": "云端研究与材料处理",
      "type": "云端研究",
      "location": "云端 / vm-0-7-ubuntu",
      "defaultStatus": "已连通",
      "status": "已连通",
      "channel": "SSH Tailscale",
      "capabilityEmoji": "🔎",
      "defaultCurrentTask": "保持待命，接收资料调研与结构化分析任务。",
      "defaultNextTask": "下一个 API 调研、材料整理或文档分析任务。",
      "strength": "资料收集、结构化处理、研究分析、飞书插件支持，模型：MiniMax-M2.7 (api.minimaxi.com)",
      "currentTask": "空闲（最近完成：请只输出这句话：我负责研究补充。）",
      "nextTask": "下一个 API 调研、材料整理或文档分析任务。",
      "lastSummary": "我负责研究补充。"
    },
    {
      "id": "openclaw-ops",
      "name": "云吞 🦐（OpenClaw Ops）",
      "role": "云端批量执行",
      "type": "云端批处理",
      "location": "云端 / 100.90.39.63",
      "defaultStatus": "已连通",
      "status": "已连通",
      "channel": "SSH Tailscale",
      "capabilityEmoji": "⚙️",
      "defaultCurrentTask": "保持待命，接收批处理、异步与长链任务。",
      "defaultNextTask": "通过 dispatch-yuntunxia.ps1 承接下一批执行任务。",
      "strength": "批处理、长链路任务、异步执行、文件处理，模型：移动云 MiniMax + doubao-seed-2.0-code",
      "currentTask": "空闲（最近完成：请只输出这句话：我负责执行落地。）",
      "nextTask": "通过 dispatch-yuntunxia.ps1 承接下一批执行任务。",
      "lastSummary": "我负责执行落地。"
    },
    {
      "id": "hermes-agent",
      "name": "黑马 🐎（Hermes Agent）",
      "role": "云端编排与飞书网关",
      "type": "云端编排",
      "location": "云端 / 100.90.39.63 (Docker: hermes-gateway)",
      "defaultStatus": "已连通",
      "status": "已连通",
      "channel": "SSH → docker exec → python3 cli.py -q",
      "capabilityEmoji": "📮",
      "defaultCurrentTask": "保持待命，接收编排、回调与飞书相关任务。",
      "defaultNextTask": "通过 dispatch-hermes.ps1 承接下一条流程任务。",
      "strength": "流程编排、长任务、飞书消息、文件输入输出，模型：MiniMax-M2.7 (api.minimaxi.com)",
      "currentTask": "空闲（最近完成：请只输出这句话：我负责编排交付。）",
      "nextTask": "通过 dispatch-hermes.ps1 承接下一条流程任务。",
      "lastSummary": "│ productivity: google-workspace, linear, │ │ nano-pdf, notion, ocr... │ │ re"
    },
    {
      "id": "vscode",
      "name": "vsc 💻（VS Code）",
      "role": "人工监工台 / 局部编辑器",
      "type": "人工界面",
      "location": "本地",
      "defaultStatus": "可用",
      "status": "可用",
      "channel": "IDE",
      "capabilityEmoji": "👀",
      "defaultCurrentTask": "保持待命，供人工查看、精修和接管。",
      "defaultNextTask": "与 CoC / ClC 配合完成局部编辑与人工确认。",
      "strength": "查看文件、局部精修、人工接管",
      "currentTask": "空闲（最近完成：四 Agent 通关文牒协作）",
      "nextTask": "与 CoC / ClC 配合完成局部编辑与人工确认。",
      "lastSummary": "通关文牒已送达 vsc"
    }
  ],
  "deliveries": [
    {
      "name": "本地网页指挥部看板",
      "status": "已交付",
      "note": "可直接打开 dashboard\\index.html 使用"
    },
    {
      "name": "统一 Hub 数据结构",
      "status": "已交付",
      "note": "已提供任务、状态、审计、适配器配置"
    },
    {
      "name": "审核门与协作制度",
      "status": "已交付",
      "note": "已提供按阶段审核与回归机制"
    },
    {
      "name": "Hub 运行合同",
      "status": "已交付",
      "note": "已提供消息格式、任务路由、审批队列和审计日志"
    },
    {
      "name": "日志看板",
      "status": "已交付",
      "note": "已支持分类过滤、关键词检索和导出当前筛选日志"
    },
    {
      "name": "资料库",
      "status": "已交付",
      "note": "已支持上传、按项目/类型/用途整理、检索与导出目录"
    },
    {
      "name": "Claude Code（ClC）本地接入",
      "status": "已交付",
      "note": "已确认本机命令为 claude，并提供了 active 配置与运行样例"
    },
    {
      "name": "汇率计算器（多 Agent 首秀）",
      "status": "已交付",
      "note": "绝味调研 Frankfurter API，CoC 编码实现，支持 30 种货币实时汇率"
    }
  ],
  "timeline": [
    "vsc 💻（VS Code） 已签收离线消息：passport-demo-debug-001",
    "vsc 💻（VS Code） 已签收离线消息：passport-demo-debug-002",
    "vsc 💻（VS Code） 已签收离线消息：passport-demo-final-001",
    "vsc 💻（VS Code） 已签收离线消息：mailbox-auto-watch",
    "Dashboard 看板 -> Dashboard 看板、CoC 🤖（Copilot CLI）、ClC 🐘（Claude Code）、绝味 🦞（OpenClaw Research）、云吞 🦐（OpenClaw Ops）、黑马 🐎（Hermes Agent）、vsc 💻（VS Code）：mailbox-auto-watch 已入箱",
    "CoC 🤖（Copilot CLI） 已签收离线消息：approval-approval-002",
    "CoC 🤖（Copilot CLI） 已签收离线消息：mailbox-auto-watch",
    "ClC 🐘（Claude Code） 已签收离线消息：minimax-anthropic-api",
    "ClC 🐘（Claude Code） 已签收离线消息：local-dashboard-integrity-001",
    "ClC 🐘（Claude Code） 已签收离线消息：mailbox-auto-watch",
    "绝味 🦞（OpenClaw Research） 已签收离线消息：minimax-anthropic-api",
    "绝味 🦞（OpenClaw Research） 已签收离线消息：mailbox-auto-watch",
    "云吞 🦐（OpenClaw Ops） 已签收离线消息：mailbox-auto-watch",
    "vsc 💻（VS Code） 已签收离线消息：mailbox-auto-watch",
    "黑马 🐎（Hermes Agent） 已签收离线消息：minimax-anthropic-api",
    "黑马 🐎（Hermes Agent） 已签收离线消息：mailbox-auto-watch",
    "Dashboard 看板 已签收离线消息：mailbox-auto-watch",
    "CoC 🤖（CoC） -> 绝味 🦞（OpenClaw Research）：claude-mem-fit-review 已入箱",
    "CoC 🤖（CoC） -> ClC 🐘（Claude Code）：claude-mem-second-opinion 已入箱",
    "Dashboard 看板 -> Dashboard 看板、CoC 🤖（Copilot CLI）、ClC 🐘（Claude Code）、绝味 🦞（OpenClaw Research）、云吞 🦐（OpenClaw Ops）、黑马 🐎（Hermes Agent）、vsc 💻（VS Code）：mailbox-auto-watch 已入箱",
    "绝味 🦞（OpenClaw Research） 已签收离线消息：claude-mem-fit-review",
    "绝味 🦞（OpenClaw Research） 已签收离线消息：mailbox-auto-watch",
    "ClC 🐘（Claude Code） 已签收离线消息：claude-mem-second-opinion",
    "ClC 🐘（Claude Code） 已签收离线消息：mailbox-auto-watch",
    "vsc 💻（VS Code） 已签收离线消息：mailbox-auto-watch",
    "云吞 🦐（OpenClaw Ops） 已签收离线消息：mailbox-auto-watch",
    "CoC 🤖（Copilot CLI） 已签收离线消息：mailbox-auto-watch",
    "黑马 🐎（Hermes Agent） 已签收离线消息：mailbox-auto-watch",
    "CoC 🤖（CoC） -> ClC 🐘（Claude Code）：dashboard-finish-handoff 已入箱",
    "ClC 🐘（Claude Code） 已签收离线消息：dashboard-finish-handoff"
  ],
  "mailbox": {
    "totalPendingReceipts": 1,
    "countsByAgent": {
      "dashboard": 1,
      "copilot-cli": 0,
      "claude-code": 0,
      "openclaw-research": 0,
      "openclaw-ops": 0,
      "hermes-agent": 0,
      "vscode": 0
    },
    "activeMessages": [
      {
        "messageId": "msg-1776510137975-y0ynrw",
        "subject": "mailbox-auto-watch",
        "body": "本地 Mailbox 自动巡检已启动：请补签收现离线消息；后续每 5 分钟会自动查收并签收一次。",
        "bodyRaw": "本地 Mailbox 自动巡检已启动：请补签收当前离线消息；后续每 5 分钟会自动查收并签收一次。",
        "priority": "P2",
        "to": "全部 Agent",
        "createdAt": "2026-04-18 19:02:17"
      }
    ]
  }
};
