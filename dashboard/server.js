const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { spawn, spawnSync } = require("child_process");
const { URL } = require("url");
const {
  autoMailboxSubject,
  compactMailboxBody,
  compactText,
  formatMailboxSummary,
  getRecipientName,
  shorten,
  singleLine
} = require("../hub/runtime/compact-text");
const root = path.resolve(__dirname, "..");
const dashboardRoot = path.resolve(__dirname, "..");
const host = process.env.HQ_DASHBOARD_HOST || "127.0.0.1";
const port = Number(process.env.HQ_DASHBOARD_PORT || 4173);

const paths = {
  approvals: path.join(root, "hub", "approvals.json"),
  tasks: path.join(root, "hub", "tasks.json"),
  auditJson: path.join(root, "hub", "audit-log.json"),
  auditJs: path.join(root, "hub", "audit-log.js"),
  state: path.join(root, "hub", "state.js"),
  mailbox: path.join(root, "hub", "mailbox.json"),
  artifactsDir: path.join(root, "hub", "artifacts"),
  mailboxWatchersDir: path.join(root, "hub", "runtime", "mailbox-watchers")
};

const mailboxRecipients = [
  {
    id: "dashboard",
    name: "Dashboard 看板",
    aliases: ["dashboard", "看板", "hq", "board"]
  },
  {
    id: "copilot-cli",
    name: "CoC 🤖（Copilot CLI）",
    aliases: ["coc", "copilot cli", "copilot-cli", "copilot", "copilotcli", "github copilot", "总控", "指挥部"]
  },
  {
    id: "claude-code",
    name: "ClC 🐘（Claude Code）",
    aliases: ["clc", "claude code", "claudecode", "claude", "主力编码"]
  },
  {
    id: "openclaw-research",
    name: "绝味 🦞（OpenClaw Research）",
    aliases: ["绝味", "openclaw research", "research", "oc research", "小龙虾"]
  },
  {
    id: "openclaw-ops",
    name: "云吞 🦐（OpenClaw Ops）",
    aliases: ["云吞", "云吞虾", "openclaw ops", "ops", "oc ops"]
  },
  {
    id: "hermes-agent",
    name: "黑马 🐎（Hermes Agent）",
    aliases: ["黑马", "hermes", "hermes agent"]
  },
  {
    id: "vscode",
    name: "vsc 💻（VS Code）",
    aliases: ["vsc", "vscode", "vs code"]
  }
];

const broadcastAliases = ["全部", "all", "broadcast", "everyone", "agents"];
const defaultMailboxPollMs = 5 * 60 * 1000;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "GET" && url.pathname === "/api/health") {
    return json(res, 200, { ok: true, mailboxPollMs: defaultMailboxPollMs });
  }

  if (req.method === "POST" && url.pathname === "/api/cockpit-action") {
    try {
      const body = await readBody(req);
      const result = handleCockpitAction(body);
      return json(res, 200, result);
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/mailbox/messages") {
    try {
      const body = await readBody(req);
      const result = createMailboxMessage(body);
      return json(res, 200, result);
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "GET" && url.pathname === "/api/mailbox/poll") {
    try {
      const agentId = url.searchParams.get("agent");
      const cursor = Number(url.searchParams.get("cursor") || "0");
      return json(res, 200, pollMailbox(agentId, Number.isFinite(cursor) ? cursor : 0));
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/mailbox/ack") {
    try {
      const body = await readBody(req);
      const result = acknowledgeMailbox(body);
      return json(res, 200, result);
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/mailbox/ensure-watchers") {
    try {
      const body = await readBody(req);
      return json(res, 200, ensureMailboxWatchers(body));
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "GET" && url.pathname === "/api/mailbox/unread-count") {
    try {
      const agentId = url.searchParams.get("agent");
      return json(res, 200, getMailboxUnreadCount(agentId));
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "GET" && url.pathname === "/api/mailbox/overview") {
    try {
      return json(res, 200, getMailboxOverview());
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/demo/passport-run") {
    try {
      const body = await readBody(req);
      return json(res, 200, startPassportDemo(body));
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/demo/open-passport-vscode") {
    try {
      const body = await readBody(req);
      return json(res, 200, openPassportInVsCode(body));
    } catch (error) {
      return json(res, 500, { ok: false, message: error.message });
    }
  }

  if (req.method === "GET") {
    return serveStatic(url.pathname, res);
  }

  json(res, 404, { ok: false, message: "Not found" });
});

server.listen(port, host, () => {
  console.log(`HQ dashboard server running at http://${host}:${port}/dashboard/index.html`);
});

function handleCockpitAction(body) {
  const { section, action, item } = body || {};
  if (!section || !action || !item) {
    throw new Error("Missing section/action/item");
  }

  const docs = loadHubDocs();
  const timestamp = now();
  let message = "操作已记录。";
  let createdTaskId = null;

  if (section === "approvals") {
    const approval = docs.approvalsDoc.approvals.find((entry) => entry.approvalId === item.approvalId);
    if (!approval) {
      throw new Error("Approval not found");
    }

    const selectedOption = Array.isArray(approval.options)
      ? approval.options.find((entry) => `option-${entry.key}` === action)
      : null;

    if (selectedOption) {
      approval.status = "已批准";
      approval.decidedAt = timestamp;
      approval.selectedOption = selectedOption.key;
      approval.selectedOptionLabel = selectedOption.label;
      approval.decisionNote = selectedOption.note || "";
      message = `已确认：${approval.title} → ${selectedOption.label}`;
    } else if (action === "approve") {
      approval.status = "已批准";
      approval.decidedAt = timestamp;
      message = `已批准：${approval.title}`;
    } else if (action === "reject") {
      approval.status = "已驳回";
      approval.decidedAt = timestamp;
      message = `已驳回：${approval.title}`;
    } else if (action === "later") {
      approval.status = "暂缓";
      approval.decidedAt = timestamp;
      message = `已暂缓：${approval.title}`;
    } else {
      throw new Error("Unsupported approval action");
    }
  } else if (section === "roadmap") {
    if (action === "create-task" || action === "assign-coc") {
      createdTaskId = createTaskDraft(docs.tasksDoc.tasks, {
        title: item.title,
        goal: item.note,
        priority: item.priority,
        assignedAgents: action === "assign-coc" ? ["copilot-cli"] : [],
        source: "roadmap"
      }, timestamp);
      message = `已创建任务草案：${item.title}`;
    } else if (action === "queue-approval") {
      createApprovalDraft(docs.approvalsDoc.approvals, item, timestamp);
      message = `已加入待审批：${item.title}`;
    } else {
      throw new Error("Unsupported roadmap action");
    }
  } else if (section === "risks") {
    if (action === "fix-task") {
      createdTaskId = createTaskDraft(docs.tasksDoc.tasks, {
        title: `处理风险：${item.title}`,
        goal: `${item.impact} 建议动作：${item.action}`,
        priority: "P1",
        assignedAgents: ["copilot-cli"],
        source: "risk"
      }, timestamp);
      message = `已创建风险修复任务：${item.title}`;
    } else if (action === "to-approval") {
      createApprovalDraft(docs.approvalsDoc.approvals, {
        title: `处理风险：${item.title}`,
        note: item.impact,
        priority: "高"
      }, timestamp);
      message = `已将风险转入待审批：${item.title}`;
    } else {
      throw new Error("Unsupported risk action");
    }
  } else {
    throw new Error("Unsupported section");
  }

  const event = createCockpitAuditEvent(section, action, item, timestamp, message, createdTaskId);
  appendAuditEvent(docs, event, {
    timestamp,
    taskId: createdTaskId || item.taskId || item.approvalId || item.title,
    agent: "CoC 🤖（Copilot CLI）",
    action: "cockpit-action",
    status: "success",
    message: `${section}:${action}`,
    summary: message
  }, message);
  syncCockpitState(docs.state, docs.approvalsDoc.approvals, docs.tasksDoc.tasks, event, message, timestamp);
  syncMailboxState(docs.state, docs.mailboxDoc);
  persistHubDocs(docs);

  return { ok: true, message };
}

function createMailboxMessage(body) {
  const docs = loadHubDocs();
  const timestamp = now();
  const parsed = parseMailboxInput(body);
  const recipients = parsed.recipients;

  if (!recipients.length) {
    throw new Error("No mailbox recipients resolved");
  }

  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const message = {
    messageId,
    seq: docs.mailboxDoc.nextSeq,
    from: parsed.from,
    to: parsed.to,
    recipients,
    priority: parsed.priority,
    subject: parsed.subject,
    subjectAuto: autoMailboxSubject(parsed.subject, parsed.body),
    bodyRaw: parsed.body,
    bodyCompact: compactMailboxBody(parsed.body),
    body: parsed.body,
    kind: parsed.kind,
    source: parsed.source,
    createdAt: timestamp,
    status: "active"
  };

  docs.mailboxDoc.nextSeq += 1;
  docs.mailboxDoc.messages.push(message);

  recipients.forEach((agentId) => {
    docs.mailboxDoc.messageReceipts.push({
      messageId,
      agentId,
      status: "new",
      deliveredAt: null,
      acknowledgedAt: null,
      lastSeenAt: null
    });
  });

  refreshMailboxStatuses(docs.mailboxDoc);
  const summary = formatMailboxSummary(message, docs.state);
  const event = createMailboxAuditEvent("received", message, timestamp, `${summary} 已入箱`);
  appendAuditEvent(docs, event, {
    timestamp,
    taskId: messageId,
    agent: parsed.from,
    action: "mailbox-message",
    status: "success",
    message: `mailbox:${parsed.to}`,
    summary: `${summary} 已入箱`
  }, `${summary} 已入箱`);
  syncMailboxState(docs.state, docs.mailboxDoc, event, timestamp);
  persistHubDocs(docs);

  return {
    ok: true,
    message: `${summary} 已入箱`,
    mailboxPollMs: defaultMailboxPollMs,
    mailbox: serializeMailboxMessage(message, docs.mailboxDoc, docs.state)
  };
}

function pollMailbox(agentId, cursor) {
  const docs = loadHubDocs();
  const recipient = getRecipientById(agentId);
  if (!recipient) {
    throw new Error("Unknown mailbox agent");
  }

  const effectiveCursor = Number.isFinite(cursor) ? cursor : 0;
  const targetReceipts = docs.mailboxDoc.messageReceipts
    .filter((receipt) => receipt.agentId === agentId && receipt.status !== "acknowledged")
    .map((receipt) => ({
      receipt,
      message: docs.mailboxDoc.messages.find((entry) => entry.messageId === receipt.messageId)
    }))
    .filter((entry) => entry.message && entry.message.seq > effectiveCursor)
    .sort((left, right) => left.message.seq - right.message.seq);

  const deliveredAt = now();
  targetReceipts.forEach(({ receipt }) => {
    if (receipt.status === "new") {
      receipt.status = "delivered";
      receipt.deliveredAt = receipt.deliveredAt || deliveredAt;
    }
    receipt.lastSeenAt = deliveredAt;
  });

  refreshMailboxStatuses(docs.mailboxDoc);
  syncMailboxState(docs.state, docs.mailboxDoc);
  persistHubDocs(docs);

  const items = targetReceipts.map(({ message }) => serializeMailboxMessage(message, docs.mailboxDoc, docs.state));
  return {
    ok: true,
    agentId,
    agentName: recipient.name,
    items,
    nextCursor: items.length ? items[items.length - 1].seq : effectiveCursor,
    unreadCount: countUnreadReceipts(docs.mailboxDoc, agentId),
    pollIntervalMs: defaultMailboxPollMs
  };
}

function acknowledgeMailbox(body) {
  const { agentId, messageIds } = body || {};
  if (!agentId || !Array.isArray(messageIds) || !messageIds.length) {
    throw new Error("Missing agentId/messageIds");
  }

  const docs = loadHubDocs();
  const recipient = getRecipientById(agentId);
  if (!recipient) {
    throw new Error("Unknown mailbox agent");
  }

  const timestamp = now();
  const updated = [];

  docs.mailboxDoc.messageReceipts.forEach((receipt) => {
    if (receipt.agentId !== agentId || !messageIds.includes(receipt.messageId)) {
      return;
    }

    receipt.status = "acknowledged";
    receipt.acknowledgedAt = timestamp;
    receipt.lastSeenAt = timestamp;
    updated.push(receipt.messageId);
  });

  if (!updated.length) {
    throw new Error("No matching mailbox receipts");
  }

  refreshMailboxStatuses(docs.mailboxDoc);
  updated.forEach((messageId) => {
    const message = docs.mailboxDoc.messages.find((entry) => entry.messageId === messageId);
    if (!message) {
      return;
    }
    const summary = `${recipient.name} 已签收离线消息：${message.subjectAuto || autoMailboxSubject(message.subject, message.bodyRaw || message.body || "")}`;
    const event = createMailboxAuditEvent("acknowledged", message, timestamp, summary, agentId);
    appendAuditEvent(docs, event, {
      timestamp,
      taskId: messageId,
      agent: recipient.name,
      action: "mailbox-ack",
      status: "success",
      message: `mailbox:ack:${agentId}`,
      summary
    }, summary);
  });
  syncMailboxState(docs.state, docs.mailboxDoc);
  persistHubDocs(docs);

  return {
    ok: true,
    message: `${recipient.name} 已签收 ${updated.length} 条离线消息。`,
    unreadCount: countUnreadReceipts(docs.mailboxDoc, agentId)
  };
}

function getMailboxUnreadCount(agentId) {
  const docs = loadHubDocs();
  const recipient = getRecipientById(agentId);
  if (!recipient) {
    throw new Error("Unknown mailbox agent");
  }

  return {
    ok: true,
    agentId,
    agentName: recipient.name,
    unreadCount: countUnreadReceipts(docs.mailboxDoc, agentId)
  };
}

function getMailboxOverview() {
  const docs = loadHubDocs();
  refreshMailboxStatuses(docs.mailboxDoc);
  syncMailboxState(docs.state, docs.mailboxDoc);
  persistHubDocs(docs);

  const countsByAgent = {};
  mailboxRecipients.forEach((recipient) => {
    const receipts = docs.mailboxDoc.messageReceipts.filter((entry) => entry.agentId === recipient.id);
    countsByAgent[recipient.id] = {
      name: recipient.name,
      unread: receipts.filter((entry) => entry.status !== "acknowledged").length,
      new: receipts.filter((entry) => entry.status === "new").length,
      delivered: receipts.filter((entry) => entry.status === "delivered").length
    };
  });

  const messages = docs.mailboxDoc.messages
    .filter((message) => message.status !== "archived")
    .sort((left, right) => right.seq - left.seq)
    .slice(0, 8)
    .map((message) => serializeMailboxMessage(message, docs.mailboxDoc, docs.state));

  return {
    ok: true,
    summary: {
      activeMessages: messages.length,
      totalPendingReceipts: docs.mailboxDoc.messageReceipts.filter((entry) => entry.status !== "acknowledged").length,
      countsByAgent,
      pollIntervalMs: defaultMailboxPollMs
    },
    messages
  };
}

function startPassportDemo(body) {
  const taskId = body?.taskId || `passport-demo-${Date.now()}`;
  const scriptPath = path.join(root, "hub", "runtime", "run-passport-demo.ps1");

  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Passport demo script not found: ${scriptPath}`);
  }

  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", scriptPath,
      "-TaskId", taskId,
      "-DashboardBaseUrl", `http://127.0.0.1:${port}`
    ],
    {
      detached: true,
      stdio: "ignore"
    }
  );

  child.unref();

  return {
    ok: true,
    taskId,
    message: `通关文牒协作演示已启动：${taskId}`
  };
}

function openPassportInVsCode(body) {
  const docs = loadHubDocs();
  const message = resolvePassportMessage(docs.mailboxDoc, body);
  if (!message) {
    throw new Error("未找到可打开的通关文牒消息");
  }

  const artifactPath = writePassportArtifact(message);
  openFileInVsCode(artifactPath);

  return {
    ok: true,
    message: `已在 VS Code 中打开通关文牒：${message.subjectAuto || message.subject || message.messageId}`,
    artifactPath,
    messageId: message.messageId
  };
}

function ensureMailboxWatchers(body) {
  const agentIds = normalizeWatcherAgentIds(body?.agentIds);
  if (!agentIds.length) {
    throw new Error("No mailbox agents selected");
  }

  const scriptPath = path.join(root, "hub", "runtime", "poll-mailbox.ps1");
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Mailbox watcher script not found: ${scriptPath}`);
  }

  fs.mkdirSync(paths.mailboxWatchersDir, { recursive: true });

  const started = [];
  const alreadyRunning = [];
  agentIds.forEach((agentId) => {
    if (isMailboxWatcherRunning(agentId)) {
      alreadyRunning.push(agentId);
      return;
    }

    const pidPath = getMailboxWatcherPidPath(agentId);
    const watcherPid = startMailboxWatcher(scriptPath, agentId);
    fs.writeFileSync(pidPath, String(watcherPid), "utf8");
    started.push(agentId);
  });

  const notice = createMailboxMessage({
    from: "Dashboard 看板",
    to: "全部 Agent",
    priority: "P2",
    subject: "mailbox-auto-watch",
    body: "本地 Mailbox 自动巡检已启动：请补签收当前离线消息；后续每 5 分钟会自动查收并签收一次。",
    kind: "broadcast",
    source: "dashboard-mailbox-watch"
  });

  const agentLabels = agentIds.map((agentId) => getRecipientById(agentId)?.name || agentId).join("、");
  const suffix = started.length
    ? `已启动：${started.map((agentId) => getRecipientById(agentId)?.name || agentId).join("、")}`
    : "所选 Agent 的自动巡检均已在运行";

  return {
    ok: true,
    started,
    alreadyRunning,
    message: `${suffix}。已广播补签收通知给：${agentLabels}。`,
    noticeMessageId: notice.mailbox?.messageId || null,
    mailboxPollMs: defaultMailboxPollMs
  };
}

function loadHubDocs() {
  return {
    approvalsDoc: readJson(paths.approvals, { approvals: [] }),
    tasksDoc: readJson(paths.tasks, { tasks: [] }),
    auditJsonDoc: readJson(paths.auditJson, { logs: [] }),
    auditJsDoc: readAssignedObject(paths.auditJs, "window.HQ_AUDIT_LOG", { events: [] }),
    state: readAssignedObject(paths.state, "window.HQ_STATE", {}),
    mailboxDoc: readMailboxDoc(paths.mailbox)
  };
}

function persistHubDocs(docs) {
  writeJson(paths.approvals, docs.approvalsDoc);
  writeJson(paths.tasks, docs.tasksDoc);
  writeJson(paths.auditJson, docs.auditJsonDoc);
  writeAssignedObject(paths.auditJs, "window.HQ_AUDIT_LOG", docs.auditJsDoc);
  writeAssignedObject(paths.state, "window.HQ_STATE", docs.state);
  writeJson(paths.mailbox, docs.mailboxDoc);
  scheduleHubBackup();
}

function scheduleHubBackup() {
  const backupScript = path.join(root, "hub", "runtime", "run-hub-backup.js");
  const child = spawn(
    process.execPath,
    [backupScript, "--hub-root", root, "--reason", "dashboard-write"],
    {
      detached: true,
      stdio: "ignore"
    }
  );
  child.unref();
}

function appendAuditEvent(docs, event, auditLogEntry, timelineMessage) {
  docs.auditJsonDoc.logs.push(auditLogEntry);
  docs.auditJsDoc.events.push(event);
  docs.state.meta = docs.state.meta || {};
  docs.state.timeline = Array.isArray(docs.state.timeline) ? docs.state.timeline : [];
  docs.state.meta.lastUpdated = auditLogEntry.timestamp;
  const ticker = normalizeTickerItems(docs.state.meta.tickerItems);
  docs.state.meta.tickerItems = dedupeTickerItems([makeTickerItem(event, timelineMessage), ...ticker]).slice(0, 6);
  pushTimelineEntry(docs.state.timeline, timelineMessage);
}

function syncCockpitState(state, approvals, tasks, event, message, timestamp) {
  state.meta = state.meta || {};
  state.portfolio = state.portfolio || {};
  state.approvals = approvals
    .filter((item) => item.status === "待处理")
    .map((item) => ({
      approvalId: item.approvalId,
      taskId: item.taskId,
      title: item.title,
      owner: item.owner,
      urgency: item.priority || "中",
      status: item.status,
      reason: item.reason,
      decisionType: item.decisionType || null,
      selectedOption: item.selectedOption || null,
      selectedOptionLabel: item.selectedOptionLabel || null,
      options: Array.isArray(item.options)
        ? item.options.map((entry) => ({
            key: entry.key,
            label: entry.label,
            note: entry.note || ""
          }))
        : []
    }));
  state.portfolio.waitingApprovals = state.approvals.length;
  state.portfolio.activeProjects = tasks.filter((item) => ["queued", "running", "review"].includes(item.currentStage)).length;
  state.portfolio.blockedItems = tasks.filter((item) => item.currentStage === "blocked").length;
  state.meta.lastUpdated = timestamp;
}

function syncMailboxState(state, mailboxDoc, event, timestamp) {
  state.meta = state.meta || {};
  state.mailbox = buildMailboxState(mailboxDoc);
  if (timestamp) {
    state.meta.lastUpdated = timestamp;
  }
  if (event) {
    const ticker = normalizeTickerItems(state.meta.tickerItems);
    state.meta.tickerItems = dedupeTickerItems([makeTickerItem(event, event.summary), ...ticker]).slice(0, 6);
  }
}

function buildMailboxState(mailboxDoc) {
  const countsByAgent = {};
  mailboxRecipients.forEach((recipient) => {
    countsByAgent[recipient.id] = countUnreadReceipts(mailboxDoc, recipient.id);
  });

  return {
    totalPendingReceipts: mailboxDoc.messageReceipts.filter((entry) => entry.status !== "acknowledged").length,
    countsByAgent,
    activeMessages: mailboxDoc.messages.filter((entry) => entry.status !== "archived").slice(-6).map((message) => ({
      messageId: message.messageId,
      subject: message.subjectAuto || autoMailboxSubject(message.subject, message.bodyRaw || message.body || ""),
      body: message.bodyCompact || compactMailboxBody(message.bodyRaw || message.body || ""),
      bodyRaw: message.bodyRaw || message.body || "",
      priority: message.priority,
      to: message.to,
      createdAt: message.createdAt
    }))
  };
}

function createTaskDraft(tasks, source, timestamp) {
  const taskId = `draft-${Date.now()}`;
  tasks.push({
    taskId,
    title: source.title,
    goal: source.goal,
    priority: source.priority || "P2",
    owner: "MCTMilk",
    currentStage: "queued",
    assignedAgents: source.assignedAgents || [],
    acceptanceCriteria: [],
    humanReadableStatus: "已创建任务草案，等待指派与执行。",
    lastUpdated: timestamp,
    createdBy: "cockpit-action",
    source: source.source
  });
  return taskId;
}

function createApprovalDraft(approvals, item, timestamp) {
  approvals.push({
    approvalId: `approval-${Date.now()}`,
    taskId: item.taskId || `draft-${Date.now()}`,
    title: item.title.startsWith("确认") ? item.title : `确认推进：${item.title}`,
    owner: "MCTMilk",
    priority: item.priority || "中",
    reason: item.note || item.reason || "由驾驶舱动作创建。",
    status: "待处理",
    createdAt: timestamp
  });
}

function createCockpitAuditEvent(section, action, item, timestamp, message, taskId) {
  return {
    eventId: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp,
    actor: "copilot-cli",
    category: "cockpit",
    level: "info",
    taskId: taskId || item.taskId || item.approvalId || item.title,
    stage: "action",
    tags: ["cockpit", section, action],
    summary: message,
    detail: `驾驶舱动作执行：${section}/${action}`
  };
}

function createMailboxAuditEvent(stage, message, timestamp, summary, actorId = "openclaw-research") {
  return {
    eventId: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp,
    actor: actorId,
    category: "mailbox",
    level: stage === "acknowledged" ? "info" : "warn",
    taskId: message.messageId,
    stage: stage === "acknowledged" ? "done" : "message",
    tags: ["mailbox", stage, ...message.recipients],
    summary,
    detail: `Mailbox ${stage}：${message.from} -> ${message.to} · ${compactMailboxBody(message.bodyRaw || message.body || "").slice(0, 160)}`
  };
}

function makeTickerItem(event, message) {
  return {
    text: event.category === "mailbox" ? `【✉ 离】${message}` : `【🎛 动】${message}`,
    eventId: event.eventId,
    taskId: event.taskId,
    actor: event.actor,
    stage: event.stage,
    timestamp: event.timestamp
  };
}

function parseMailboxInput(body) {
  if (!body || (typeof body !== "object")) {
    throw new Error("Missing mailbox payload");
  }

  if (body.text) {
    return parseMailboxText(body.text, body.from || "Feishu 用户", body.source || "feishu-mailbox");
  }

  const resolved = resolveRecipients(body.to);
  if (!resolved.recipients.length) {
    throw new Error("Mailbox recipient not recognized");
  }

  const messageBody = String(body.body || "").trim();
  if (!messageBody) {
    throw new Error("Mailbox body is empty");
  }

  return {
    from: compactText(body.from || "Feishu 用户", 40),
    to: resolved.label,
    recipients: resolved.recipients,
    priority: normalizePriority(body.priority),
    subject: compactText(body.subject || "", 40),
    body: messageBody,
    kind: body.kind || "note",
    source: body.source || "mailbox-api"
  };
}

function resolvePassportMessage(mailboxDoc, body) {
  const byId = body?.messageId
    ? mailboxDoc.messages.find((entry) => entry.messageId === body.messageId)
    : null;
  if (byId) {
    return byId;
  }

  return mailboxDoc.messages
    .filter((entry) =>
      Array.isArray(entry.recipients)
      && entry.recipients.includes("vscode")
      && isPassportMessage(entry)
    )
    .sort((left, right) => right.seq - left.seq)[0] || null;
}

function isPassportMessage(message) {
  const subject = `${message.subjectAuto || ""} ${message.subject || ""}`.toLowerCase();
  const body = String(message.bodyRaw || message.body || "");
  return subject.includes("passport-demo") || body.includes("通关文牒");
}

function writePassportArtifact(message) {
  const passportDir = path.join(paths.artifactsDir, "passport-demo");
  fs.mkdirSync(passportDir, { recursive: true });

  const baseName = sanitizeFileName(message.subjectAuto || message.subject || message.messageId);
  const filePath = path.join(passportDir, `${baseName}.md`);
  const content = [
    "# 通关文牒",
    "",
    `- 消息 ID：${message.messageId}`,
    `- 主题：${message.subjectAuto || message.subject || "未命名"}`,
    `- 投递目标：${message.to}`,
    `- 发送时间：${message.createdAt}`,
    "",
    "```text",
    String(message.bodyRaw || message.body || "").trim(),
    "```",
    ""
  ].join("\n");

  fs.writeFileSync(filePath, content, "utf8");
  return filePath;
}

function openFileInVsCode(filePath) {
  const probe = spawnSync(
    "cmd.exe",
    ["/c", "where", "code"],
    {
      stdio: "ignore",
      windowsHide: true
    }
  );
  if (probe.status !== 0) {
    throw new Error("未检测到 VS Code 的 code 命令，请先在系统 PATH 中启用它。");
  }

  const child = spawn(
    "cmd.exe",
    ["/c", "start", "", "code", "-r", filePath],
    {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    }
  );
  child.unref();
}

function sanitizeFileName(value) {
  return String(value || "passport")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "passport";
}

function startMailboxWatcher(scriptPath, agentId) {
  const cursorPath = path.join(paths.mailboxWatchersDir, `${agentId}.cursor`);
  const command = [
    `$proc = Start-Process -FilePath 'powershell.exe' -ArgumentList @(`,
    `'-NoProfile',`,
    `'-ExecutionPolicy', 'Bypass',`,
    `'-File', '${toPowerShellLiteral(scriptPath)}',`,
    `'-AgentId', '${toPowerShellLiteral(agentId)}',`,
    `'-Mode', 'watch',`,
    `'-CursorPath', '${toPowerShellLiteral(cursorPath)}',`,
    `'-IntervalSeconds', '${String(defaultMailboxPollMs / 1000)}',`,
    `'-AutoAcknowledge'`,
    `) -WindowStyle Hidden -PassThru;`,
    `Write-Output $proc.Id`
  ].join(" ");

  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-Command", command],
    {
      encoding: "utf8",
      windowsHide: true
    }
  );

  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "Mailbox watcher start failed").trim());
  }

  const pid = Number.parseInt(String(result.stdout || "").trim(), 10);
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error("Mailbox watcher did not return a valid PID");
  }

  return pid;
}

function toPowerShellLiteral(value) {
  return String(value || "").replace(/'/g, "''");
}

function normalizeWatcherAgentIds(agentIds) {
  const input = Array.isArray(agentIds) && agentIds.length
    ? agentIds
    : mailboxRecipients
      .map((entry) => entry.id)
      .filter((agentId) => agentId !== "dashboard");

  return [...new Set(input.filter((agentId) => getRecipientById(agentId)))];
}

function getMailboxWatcherPidPath(agentId) {
  return path.join(paths.mailboxWatchersDir, `${agentId}.pid`);
}

function isMailboxWatcherRunning(agentId) {
  const pidPath = getMailboxWatcherPidPath(agentId);
  if (!fs.existsSync(pidPath)) {
    return false;
  }

  const pid = Number.parseInt(fs.readFileSync(pidPath, "utf8").trim(), 10);
  if (!Number.isInteger(pid) || pid <= 0) {
    fs.rmSync(pidPath, { force: true });
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch {
    fs.rmSync(pidPath, { force: true });
    return false;
  }
}

function parseMailboxText(text, from, source) {
  let rest = String(text || "").trim();
  if (!rest) {
    throw new Error("Mailbox text is empty");
  }

  let priority = "P2";
  const priorityMatch = rest.match(/^\[(P[0-3])\]\s*/i);
  if (priorityMatch) {
    priority = normalizePriority(priorityMatch[1]);
    rest = rest.slice(priorityMatch[0].length);
  }

  if (!rest.startsWith("@")) {
    throw new Error("Mailbox text must start with @recipient");
  }

  const recipientMatch = extractRecipient(rest.slice(1));
  if (!recipientMatch) {
    throw new Error("Mailbox recipient not recognized");
  }

  rest = recipientMatch.rest;
  let subject = "";
  if (rest.startsWith("#")) {
    const subjectMatch = rest.match(/^#([^\s]+)\s*/);
    if (subjectMatch) {
      subject = subjectMatch[1];
      rest = rest.slice(subjectMatch[0].length);
    }
  }

  const messageBody = rest.trim();
  if (!messageBody) {
    throw new Error("Mailbox body is empty");
  }

  return {
    from: compactText(from, 40),
    to: recipientMatch.label,
    recipients: recipientMatch.recipients,
    priority,
    subject: compactText(subject, 40),
    body: messageBody,
    kind: recipientMatch.isBroadcast ? "broadcast" : "note",
    source
  };
}

function extractRecipient(afterAt) {
  const source = afterAt.trimStart();
  const candidates = buildRecipientCandidates();
  const lower = source.toLowerCase();

  for (const candidate of candidates) {
    if (!lower.startsWith(candidate.match.toLowerCase())) {
      continue;
    }

    const nextChar = source[candidate.match.length];
    if (nextChar && ![" ", "\t", "#"].includes(nextChar)) {
      continue;
    }

    return {
      label: candidate.label,
      recipients: candidate.recipients,
      isBroadcast: candidate.isBroadcast,
      rest: source.slice(candidate.match.length).trimStart()
    };
  }

  return null;
}

function buildRecipientCandidates() {
  const direct = mailboxRecipients.flatMap((recipient) =>
    recipient.aliases.map((alias) => ({
      match: alias,
      label: recipient.name,
      recipients: [recipient.id],
      isBroadcast: false
    }))
  );

  const broadcast = broadcastAliases.map((alias) => ({
    match: alias,
    label: "全部 Agent",
    recipients: mailboxRecipients.map((recipient) => recipient.id),
    isBroadcast: true
  }));

  return [...direct, ...broadcast].sort((left, right) => right.match.length - left.match.length);
}

function resolveRecipients(value) {
  if (!value) {
    return { label: "", recipients: [] };
  }

  const token = String(value).trim();
  const fromText = extractRecipient(token.startsWith("@") ? token.slice(1) : token);
  if (fromText) {
    return {
      label: fromText.label,
      recipients: fromText.recipients
    };
  }

  return { label: "", recipients: [] };
}

function countUnreadReceipts(mailboxDoc, agentId) {
  return mailboxDoc.messageReceipts.filter((entry) => entry.agentId === agentId && entry.status !== "acknowledged").length;
}

function refreshMailboxStatuses(mailboxDoc) {
  mailboxDoc.messages.forEach((message) => {
    const receipts = mailboxDoc.messageReceipts.filter((entry) => entry.messageId === message.messageId);
    message.status = receipts.every((entry) => entry.status === "acknowledged") ? "archived" : "active";
  });
}

function serializeMailboxMessage(message, mailboxDoc, state) {
  const receipts = mailboxDoc.messageReceipts
    .filter((entry) => entry.messageId === message.messageId)
    .map((entry) => ({
      agentId: entry.agentId,
      name: getRecipientName(entry.agentId, state),
      status: entry.status,
      deliveredAt: entry.deliveredAt,
      acknowledgedAt: entry.acknowledgedAt
    }));

  return {
    messageId: message.messageId,
    seq: message.seq,
    from: message.from,
    to: message.to,
    recipients: message.recipients,
    priority: message.priority,
    subject: message.subjectAuto || autoMailboxSubject(message.subject, message.bodyRaw || message.body || ""),
    body: message.bodyCompact || compactMailboxBody(message.bodyRaw || message.body || ""),
    bodyRaw: message.bodyRaw || message.body || "",
    kind: message.kind,
    createdAt: message.createdAt,
    status: message.status,
    receipts
  };
}

function getRecipientById(agentId) {
  return mailboxRecipients.find((entry) => entry.id === agentId) || null;
}

function readMailboxDoc(filePath) {
  const fallback = {
    version: 1,
    nextSeq: 1,
    messages: [],
    messageReceipts: []
  };

  const doc = readJson(filePath, fallback);
  doc.version = 1;
  doc.nextSeq = Number(doc.nextSeq || 1);
  doc.messages = Array.isArray(doc.messages) ? doc.messages : [];
  doc.messageReceipts = Array.isArray(doc.messageReceipts) ? doc.messageReceipts : [];
  return doc;
}

function normalizePriority(value) {
  const normalized = String(value || "P2").toUpperCase();
  return ["P0", "P1", "P2", "P3"].includes(normalized) ? normalized : "P2";
}

function normalizeTickerItems(items) {
  return (items || [])
    .map((item) => typeof item === "string" ? { text: item } : item)
    .filter((item) => item && item.text);
}

function dedupeTickerItems(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.eventId || ""}:${item.text}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function pushTimelineEntry(timeline, entry) {
  if (!entry) {
    return;
  }

  if (timeline[timeline.length - 1] === entry) {
    return;
  }

  timeline.push(entry);
  if (timeline.length > 30) {
    timeline.splice(0, timeline.length - 30);
  }
}

function serveStatic(pathname, res) {
  const resolved = pathname === "/" ? "/dashboard/index.html" : pathname;
  const safePath = path.normalize(path.join(dashboardRoot, resolved));
  if (!safePath.startsWith(dashboardRoot) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    return json(res, 404, { ok: false, message: "Not found" });
  }

  const contentType = getContentType(safePath);
  res.writeHead(200, { "Content-Type": contentType });
  fs.createReadStream(safePath).pipe(res);
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8"
  }[ext] || "text/plain; charset=utf-8";
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  return JSON.parse(stripBom(fs.readFileSync(filePath, "utf8")));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function readAssignedObject(filePath, prefix, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  const raw = stripBom(fs.readFileSync(filePath, "utf8")).trim();
  const source = raw.replace(new RegExp(`^${escapeRegex(prefix)}\\s*=\\s*`), "").replace(/;\s*$/, "");
  return vm.runInNewContext(`(${source})`);
}

function writeAssignedObject(filePath, prefix, value) {
  fs.writeFileSync(filePath, `${prefix} = ${JSON.stringify(value, null, 2)};\n`, "utf8");
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function json(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function now() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function stripBom(text) {
  return text.replace(/^\uFEFF/, "");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
