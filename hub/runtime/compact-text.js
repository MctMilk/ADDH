"use strict";

function singleLine(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function shorten(value, limit) {
  const text = singleLine(value);
  if (!text || text.length <= limit) {
    return text;
  }

  return `${text.slice(0, Math.max(0, limit - 1))}…`;
}

function compactText(value, limit = 120) {
  let text = singleLine(value);
  if (!text) {
    return "";
  }

  const replacements = [
    [/已经/g, "已"],
    [/正在/g, "在"],
    [/当前/g, "现"],
    [/请只回复[:：]?\s*/g, "回："],
    [/请回复[:：]?\s*/g, "回："],
    [/请给出[:：]?\s*/g, "给："],
    [/请直接[:：]?\s*/g, ""],
    [/请围绕/g, "围绕"],
    [/任务[:：]?\s*/g, ""],
    [/OpenClaw Research/g, "OCRsch"],
    [/OpenClaw Ops/g, "OCOps"],
    [/Copilot CLI/g, "CoC"],
    [/Claude Code/g, "ClC"]
  ];

  replacements.forEach(([pattern, replacement]) => {
    text = text.replace(pattern, replacement);
  });

  return shorten(text, limit);
}

function actorLabel(payload) {
  return payload.agentLabel || payload.agentDisplayName || payload.agentId || "Agent";
}

function dispatchResultSnippet(payload, title, limit = 80) {
  if (payload.status === "error") {
    return compactText(payload.error || title, limit);
  }

  if (payload.summary) {
    return compactText(payload.summary, limit);
  }

  return compactText(title, limit);
}

function formatDispatchTicker(payload, title, stage) {
  const actor = actorLabel(payload);

  if (payload.action === "start") {
    return `【▶ 启】${actor}：${compactText(title, 48)}`;
  }

  if (payload.status === "error") {
    return `【⚠ 阻】${actor}：${dispatchResultSnippet(payload, title, 64)}`;
  }

  if (stage === "review") {
    return `【👀 复】${actor}：${dispatchResultSnippet(payload, title, 64)}`;
  }

  return `【☑ 成】${actor}：${dispatchResultSnippet(payload, title, 64)}`;
}

function formatDispatchTimeline(payload, title) {
  const actor = actorLabel(payload);

  if (payload.action === "start") {
    return `${actor} 开始：${compactText(title, 64)}`;
  }

  if (payload.status === "error") {
    return `${actor} 阻塞：${dispatchResultSnippet(payload, title, 72)}`;
  }

  if (payload.status === "partial") {
    return `${actor} 待复核：${dispatchResultSnippet(payload, title, 72)}`;
  }

  return `${actor} 完成：${dispatchResultSnippet(payload, title, 72)}`;
}

function formatDispatchTaskStatus(payload, title) {
  const actor = payload.agentDisplayName || payload.agentId || "Agent";

  if (payload.action === "start") {
    return `${actor} 执行中：${compactText(title, 88)}`;
  }

  if (payload.status === "error") {
    return `${actor} 阻塞：${dispatchResultSnippet(payload, title, 88)}`;
  }

  if (payload.status === "partial") {
    return `${actor} 待复核：${dispatchResultSnippet(payload, title, 88)}`;
  }

  return `${actor} 完成：${dispatchResultSnippet(payload, title, 88)}`;
}

function formatDispatchEventDetail(payload, title) {
  const actor = payload.agentDisplayName || payload.agentId || "Agent";
  const target = payload.target || "hub";
  const channel = payload.channel || "dispatch";

  if (payload.action === "start") {
    return `${actor} -> ${target} | ${channel} | start | ${compactText(payload.message || title, 160)}`;
  }

  if (payload.status === "error") {
    return `${actor} -> ${target} | ${channel} | error | ${dispatchResultSnippet(payload, title, 160)}`;
  }

  if (payload.status === "partial") {
    return `${actor} -> ${target} | ${channel} | review | ${dispatchResultSnippet(payload, title, 160)}`;
  }

  return `${actor} -> ${target} | ${channel} | done | ${dispatchResultSnippet(payload, title, 160)}`;
}

function autoMailboxSubject(subject, body) {
  if (singleLine(subject)) {
    return compactText(subject, 36);
  }

  return compactText(body, 36);
}

function compactMailboxBody(body) {
  return compactText(body, 120);
}

function formatMailboxSummary(message, state) {
  const targetNames = (message.recipients || [])
    .map((agentId) => getRecipientName(agentId, state))
    .join("、");
  const subject = message.subjectAuto || autoMailboxSubject(message.subject, message.bodyRaw || message.body || "");
  return `${message.from} -> ${targetNames}：${subject}`;
}

function getRecipientName(agentId, state) {
  if (agentId === "dashboard") {
    return "Dashboard 看板";
  }

  const agent = (state?.agents || []).find((entry) => entry.id === agentId);
  return agent?.name || agentId;
}

module.exports = {
  actorLabel,
  autoMailboxSubject,
  compactMailboxBody,
  compactText,
  dispatchResultSnippet,
  formatDispatchEventDetail,
  formatDispatchTaskStatus,
  formatDispatchTicker,
  formatDispatchTimeline,
  formatMailboxSummary,
  getRecipientName,
  shorten,
  singleLine
};
