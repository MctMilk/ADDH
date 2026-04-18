const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { backupHubState } = require("./backup-hub-state");
const {
  compactText,
  formatDispatchEventDetail,
  formatDispatchTaskStatus,
  formatDispatchTicker,
  formatDispatchTimeline,
  shorten,
  singleLine
} = require("./compact-text");

const payload = parsePayload(process.argv.slice(2));
const hubRoot = payload.hubRoot || path.resolve(__dirname, "..");

const tasksPath = path.join(hubRoot, "tasks.json");
const approvalsPath = path.join(hubRoot, "approvals.json");
const auditJsonPath = path.join(hubRoot, "audit-log.json");
const auditJsPath = path.join(hubRoot, "audit-log.js");
const statePath = path.join(hubRoot, "state.js");

const timestamp = payload.timestamp || formatTimestamp(new Date());
const title = payload.title || deriveTitle(payload.message, payload.taskId);
const stage = mapStage(payload.action, payload.status);

const tasksDoc = readJson(tasksPath, { tasks: [] });
const approvalsDoc = readJson(approvalsPath, { approvals: [] });
const auditDoc = readJson(auditJsonPath, { logs: [] });
const auditJsDoc = readAssignedObject(auditJsPath, "window.HQ_AUDIT_LOG", { events: [] });
const state = readAssignedObject(statePath, "window.HQ_STATE", {});
const auditEvent = createAuditEvent(payload, title, timestamp, stage);

upsertTask(tasksDoc.tasks, payload, title, timestamp, stage);
auditDoc.logs.push(createAuditLogEntry(payload, title, timestamp));
auditJsDoc.events.push(auditEvent);
updateState(state, tasksDoc.tasks, approvalsDoc.approvals || [], payload, title, timestamp, stage, auditEvent);

writeJson(tasksPath, tasksDoc);
writeJson(auditJsonPath, auditDoc);
writeAssignedObject(auditJsPath, "window.HQ_AUDIT_LOG", auditJsDoc);
writeAssignedObject(statePath, "window.HQ_STATE", state);
backupHubState({ hubRoot, reason: `writeback-${payload.action || "update"}` });

function parsePayload(argv) {
  const index = argv.indexOf("--payload-b64");
  if (index === -1 || !argv[index + 1]) {
    throw new Error("Missing --payload-b64");
  }

  return JSON.parse(Buffer.from(argv[index + 1], "base64").toString("utf8"));
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  return JSON.parse(stripBom(fs.readFileSync(filePath, "utf8")));
}

function readAssignedObject(filePath, prefix, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  const raw = stripBom(fs.readFileSync(filePath, "utf8")).trim();
  const pattern = new RegExp(`^${escapeRegex(prefix)}\\s*=\\s*`);
  const source = raw.replace(pattern, "").replace(/;\s*$/, "");
  return vm.runInNewContext(`(${source})`);
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function writeAssignedObject(filePath, prefix, value) {
  fs.writeFileSync(filePath, `${prefix} = ${JSON.stringify(value, null, 2)};\n`, "utf8");
}

function upsertTask(tasks, payload, title, timestamp, stage) {
  let task = tasks.find((item) => item.taskId === payload.taskId);

  if (!task) {
    task = {
      taskId: payload.taskId,
      title,
      goal: compactText(payload.message || title, 180),
      priority: "P2",
      owner: "MCTMilk",
      currentStage: stage,
      assignedAgents: [payload.agentId],
      acceptanceCriteria: [],
      humanReadableStatus: "",
      lastUpdated: timestamp,
      createdBy: "dispatch-auto-writeback",
      executionHistory: []
    };
    tasks.push(task);
  }

  task.title = task.title || title;
  task.goal = task.goal || compactText(payload.message || title, 180);
  task.currentStage = stage;
  task.lastUpdated = timestamp;
  task.lastAgent = payload.agentId;
  task.lastStatus = payload.status;
  task.dispatchMessage = compactText(payload.message || "", 240);
  task.humanReadableStatus = buildTaskStatus(payload, title);
  task.assignedAgents = unique([...(task.assignedAgents || []), payload.agentId]);
  task.executionHistory = Array.isArray(task.executionHistory) ? task.executionHistory : [];
  task.executionHistory.push({
    timestamp,
    action: payload.action,
    agent: payload.agentId,
    status: payload.status,
    summary: compactText(payload.summary || "", 180),
    error: payload.error || ""
  });
  task.executionHistory = task.executionHistory.slice(-12);

  if (payload.action === "start") {
    task.startedAt = timestamp;
    delete task.completedAt;
    delete task.latestError;
  } else {
    if (stage === "done") {
      task.completedAt = timestamp;
      task.latestSummary = compactText(payload.summary || title, 240);
      delete task.latestError;
    } else if (stage === "blocked") {
      task.latestError = compactText(payload.error || "Unknown error", 240);
    } else if (stage === "review") {
      task.latestSummary = compactText(payload.summary || title, 240);
    }
  }
}

function updateState(state, tasks, approvals, payload, title, timestamp, stage, auditEvent) {
  state.meta = state.meta || {};
  state.portfolio = state.portfolio || {};
  state.timeline = Array.isArray(state.timeline) ? state.timeline : [];
  state.approvals = mapApprovals(approvals);
  state.meta.lastUpdated = timestamp;

  const ticker = normalizeTickerItems(state.meta.tickerItems);
  const nextTicker = makeTicker(payload, title, stage, auditEvent);
  state.meta.tickerItems = dedupeTickerItems([nextTicker, ...ticker]).slice(0, 6);
  pushTimelineEntry(state.timeline, makeTimelineEntry(payload, title));

  const counts = tasks.reduce(
    (acc, task) => {
      if (["queued", "running", "review"].includes(task.currentStage)) {
        acc.active += 1;
      }
      if (task.currentStage === "review") {
        acc.review += 1;
      }
      if (task.currentStage === "blocked") {
        acc.blocked += 1;
      }
      return acc;
    },
    { active: 0, review: 0, blocked: 0 }
  );

  state.portfolio.activeProjects = counts.active;
  state.portfolio.waitingApprovals = state.approvals.length;
  state.portfolio.blockedItems = counts.blocked;

  const agent = (state.agents || []).find((item) => item.id === payload.agentId);
  if (!agent) {
    return;
  }

  if (payload.action === "start") {
    agent.status = "执行中";
    agent.currentTask = title;
    agent.nextTask = "等待本次结果返回并自动回写。";
    return;
  }

  if (stage === "done") {
    agent.status = agent.defaultStatus || agent.status;
    agent.currentTask = `空闲（最近完成：${title}）`;
    agent.nextTask = agent.defaultNextTask || agent.nextTask;
    agent.lastSummary = compactText(payload.summary || "", 180);
    return;
  }

  if (stage === "review") {
    agent.status = "待复核";
    agent.currentTask = `待复核：${title}`;
    agent.nextTask = compactText(payload.summary || "等待人工确认结果。", 80);
    return;
  }

  agent.status = "阻塞";
  agent.currentTask = `阻塞：${title}`;
  agent.nextTask = compactText(payload.error || "等待人工处理或重试。", 80);
}

function mapApprovals(approvals) {
  return (approvals || [])
    .filter((item) => item.status !== "已完成" && item.status !== "rejected")
    .map((item) => ({
      approvalId: item.approvalId,
      taskId: item.taskId,
      title: item.title,
      owner: item.owner,
      reason: item.reason,
      urgency: item.priority || "中",
      status: item.status
    }));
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

function createAuditLogEntry(payload, title, timestamp) {
  return {
    timestamp,
    taskId: payload.taskId,
    agent: payload.agentDisplayName || payload.agentId,
    action: payload.action === "start" ? "dispatch-start" : "dispatch",
    status: payload.status,
    message: compactText(payload.message || title, 240),
    summary: compactText(payload.summary || payload.error || title, 240)
  };
}

function createAuditEvent(payload, title, timestamp, stage) {
  const isError = stage === "blocked";
  const isStart = payload.action === "start";
  const isReview = stage === "review";

  return {
    eventId: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp,
    actor: payload.agentId,
    category: "dispatch",
    level: isError ? "error" : isReview ? "warn" : "info",
    taskId: payload.taskId,
    stage,
    tags: unique([payload.agentId, payload.status, payload.action, "hub-writeback"]),
    summary: formatDispatchTimeline(payload, title),
    detail: buildEventDetail(payload, title)
  };
}

function buildEventDetail(payload, title) {
  return formatDispatchEventDetail(payload, title);
}

function buildTaskStatus(payload, title) {
  return formatDispatchTaskStatus(payload, title);
}

function makeTicker(payload, title, stage, auditEvent) {
  return {
    text: formatDispatchTicker(payload, title, stage),
    eventId: auditEvent?.eventId,
    taskId: payload.taskId,
    actor: payload.agentId,
    stage: payload.status === "error" ? "blocked" : payload.action === "start" ? "running" : stage,
    timestamp: auditEvent?.timestamp
  };
}

function makeTimelineEntry(payload, title) {
  return formatDispatchTimeline(payload, title);
}

function mapStage(action, status) {
  if (action === "start") {
    return "running";
  }

  if (status === "error") {
    return "blocked";
  }

  if (status === "partial") {
    return "review";
  }

  return "done";
}

function deriveTitle(message, taskId) {
  const firstLine = (message || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);

  if (!firstLine) {
    return taskId;
  }

  return shorten(firstLine.replace(/^任务[:：]\s*/, ""), 48);
}

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

function normalizeTickerItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      if (typeof item === "string") {
        return { text: item };
      }
      return item;
    })
    .filter((item) => item && item.text);
}

function dedupeTickerItems(items) {
  const seen = new Set();
  const result = [];

  for (const item of items) {
    const key = `${item.eventId || ""}|${item.taskId || ""}|${item.text}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(item);
  }

  return result;
}

function stripBom(text) {
  return text.replace(/^\uFEFF/, "");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatTimestamp(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
