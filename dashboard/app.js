const state = window.HQ_STATE;
const auditEvents = (window.HQ_AUDIT_LOG?.events || []).slice();
const goalBanner = document.querySelector(".goal-banner");
const goalTicker = document.getElementById("goalTicker");
const tickerPreview = document.getElementById("tickerPreview");
const sessionBackdrop = document.getElementById("sessionBackdrop");
const sessionDrawer = document.getElementById("sessionDrawer");
const sessionTitle = document.getElementById("sessionTitle");
const sessionSource = document.getElementById("sessionSource");
const sessionTranscript = document.getElementById("sessionTranscript");
const sessionPrompt = document.getElementById("sessionPrompt");
const sessionActions = document.getElementById("sessionActions");
const sessionFeedback = document.getElementById("sessionFeedback");
const sessionDiscuss = document.getElementById("sessionDiscuss");
const sessionAct = document.getElementById("sessionAct");
const sessionCopy = document.getElementById("sessionCopy");
const sessionSend = document.getElementById("sessionSend");
const sessionClose = document.getElementById("sessionClose");
const mailboxChip = document.getElementById("mailboxChip");
const mailboxSummary = document.getElementById("mailboxSummary");
const mailboxMessages = document.getElementById("mailboxMessages");
const mailboxActionsFeedback = document.getElementById("mailboxActionsFeedback");
const openPassportInVscodeButton = document.getElementById("openPassportInVscode");
const ensureMailboxWatchersButton = document.getElementById("ensureMailboxWatchers");
const mailboxAgentDisplay = {
  dashboard: "Dashboard 看板"
};
const mailboxPollIntervalMs = 5 * 60 * 1000;
const mailboxDashboardAgentId = "dashboard";
let mailboxCursor = 0;
let currentSession = null;

const title = document.getElementById("title");
title.innerHTML = "<span>AI Development</span><span>Department HQ</span>";
title.setAttribute("aria-label", state.meta.title);

const subtitle = document.getElementById("subtitle");
subtitle.textContent = "";
subtitle.hidden = true;
document.getElementById("ownerChip").textContent = `负责人：${state.meta.owner}`;
if (mailboxChip) {
  mailboxChip.textContent = "离线消息：同步中";
}

const tickerItems = state.meta.tickerItems?.length
  ? state.meta.tickerItems
  : [{ text: `【系统重点】${state.portfolio.nextMajorGoal}` }];
goalTicker.innerHTML = renderTicker(tickerItems);
bindTickerInteractions(goalBanner, goalTicker, tickerItems);
initTickerMarquee(goalBanner, goalTicker);
document.getElementById("overallHealth").textContent = state.meta.overallHealth;
document.getElementById("operatingMode").textContent = state.meta.operatingMode;
document.getElementById("lastUpdated").textContent = state.meta.lastUpdated;

const overviewCards = [
  { label: "进行中项目", value: state.portfolio.activeProjects, className: "metric-compact", targetId: "workflowPanel" },
  { label: "待审批", value: state.portfolio.waitingApprovals, className: "metric-compact", targetId: "approvalsPanel" },
  { label: "阻塞事项", value: state.portfolio.blockedItems, className: "metric-compact" },
  { label: "已完成里程碑", value: state.portfolio.completedMilestones, className: "metric-compact" },
  { label: "下一大目标", value: state.portfolio.nextMajorGoal, className: "metric-feature" }
];

renderMetrics("overviewCards", overviewCards);
bindMetricNavigation("overviewCards");
renderList("milestones", state.milestones, renderMilestone);
renderList("approvals", state.approvals, renderApproval);
renderList("priorityRoadmap", state.priorityRoadmap || [], renderRoadmapItem);
renderList("risks", state.risks, renderRisk);
renderList("deliveries", state.deliveries, renderDelivery);
renderAgents("agents", state.agents);
renderTimeline("timeline", state.timeline);
renderWorkflow("workflowFlow", state.workflow.stages);
bindQuickActions("approvals", "approvals", state.approvals || []);
bindQuickActions("priorityRoadmap", "roadmap", state.priorityRoadmap || []);
bindQuickActions("risks", "risks", state.risks || []);
bindSessionTriggers("approvals", "approvals", state.approvals || []);
bindSessionTriggers("priorityRoadmap", "roadmap", state.priorityRoadmap || []);
bindSessionTriggers("risks", "risks", state.risks || []);
bindSessionChrome();
bindMailboxActions();
initMailboxPolling();

function renderMetrics(containerId, metrics) {
  const container = document.getElementById(containerId);
  container.innerHTML = metrics
    .map(
      ({ label, value, className = "", targetId = "" }) => `
        <article class="metric-card ${escapeHtml(className)}">
          <span>${escapeHtml(label)}</span>
          ${targetId
            ? `<button type="button" class="metric-value-button" data-target="${escapeHtml(targetId)}">${escapeHtml(String(value))}</button>`
            : `<strong>${escapeHtml(String(value))}</strong>`}
        </article>
      `
    )
    .join("");
}

function bindMetricNavigation(containerId) {
  const container = document.getElementById(containerId);
  if (!container) {
    return;
  }

  container.querySelectorAll(".metric-value-button").forEach((button) => {
    button.addEventListener("click", () => {
      const target = document.getElementById(button.dataset.target);
      if (!target) {
        return;
      }

      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function renderList(containerId, items, renderer) {
  const container = document.getElementById(containerId);
  container.innerHTML = items.map((item, index) => renderer(item, index, items)).join("");
}

function renderMilestone(item, index, all) {
  const isCompleted = item.status === "已完成";
  const isFirstIncomplete = !isCompleted && !all.slice(0, index).some((m) => m.status !== "已完成");
  const activeClass = isFirstIncomplete ? " milestone-active" : "";
  const statusLabel = isFirstIncomplete ? "进行中" : item.status;

  return `
    <article class="item${activeClass}">
      <div class="item-header">
        <h3>${escapeHtml(item.name)}</h3>
        ${badge(statusLabel)}
      </div>
      ${isFirstIncomplete ? `<div class="milestone-progress"><div class="milestone-progress-bar" style="width:60%"></div></div>` : ""}
      <p>${escapeHtml(item.note)}</p>
    </article>
  `;
}

function renderApproval(item) {
  const optionChips = Array.isArray(item.options) && item.options.length
    ? `
      <div class="approval-options">
        ${item.options.map((option) => `<span class="approval-option-chip">${escapeHtml(option.label)}</span>`).join("")}
      </div>
    `
    : "";

  const approvalId = item.approvalId || item.taskId || item.title;
  return `
    <article class="item" data-approval-id="${escapeHtml(String(approvalId))}">
      <div class="item-header">
        <h3>${escapeHtml(item.title)}</h3>
        ${badge(item.urgency || item.priority || "中")}
      </div>
      <p><strong>负责人：</strong>${escapeHtml(item.owner)}</p>
      <p>${escapeHtml(item.reason)}</p>
      ${optionChips}
      ${renderSessionTrigger("approvals", item)}
    </article>
  `;
}

function renderRoadmapItem(item) {
  return `
    <article class="item roadmap-item">
      <div class="item-header">
        <h3>${escapeHtml(item.title)}</h3>
        ${priorityDot(item.priority)}
      </div>
      <p>${escapeHtml(item.note)}</p>
      ${renderSessionTrigger("roadmap", item)}
    </article>
  `;
}

function renderRisk(item) {
  return `
    <article class="item">
      <div class="item-header">
        <h3>${escapeHtml(item.title)}</h3>
        ${badge(item.level)}
      </div>
      <p><strong>影响：</strong>${escapeHtml(item.impact)}</p>
      <p><strong>建议动作：</strong>${escapeHtml(item.action)}</p>
      ${renderSessionTrigger("risks", item)}
    </article>
  `;
}

function renderDelivery(item) {
  return `
    <article class="item">
      <div class="item-header">
        <h3>${escapeHtml(item.name)}</h3>
        ${badge(item.status)}
      </div>
      <p>${escapeHtml(item.note)}</p>
    </article>
  `;
}

function renderAgents(containerId, agents) {
  const container = document.getElementById(containerId);
  container.innerHTML = agents
    .map(
      (agent, index) => `
        <article class="agent-card">
          <div class="item-header agent-header">
            <h3>${escapeHtml(agent.name)}</h3>
            ${badge(agent.status)}
          </div>
          <div class="agent-meta">
            <span class="badge status-neutral">${escapeHtml(agent.location)}</span>
            <span class="badge status-neutral">${escapeHtml(agent.type || agent.channel || "未分类")}</span>
          </div>
          <div class="kv agent-attributes">
            <div class="role-inline">
              <div>
                <strong>角色：</strong>${escapeHtml(agent.role)}
                <button
                  type="button"
                  class="capability-toggle capability-inline"
                  data-target="capability-${index}"
                  aria-expanded="false"
                  title="查看能力"
                >ⓘ</button>
              </div>
            </div>
            <div id="capability-${index}" class="capability-panel" hidden>
              <strong>擅长：</strong>${escapeHtml(agent.strength)}
            </div>
          </div>
          <div class="agent-divider" aria-hidden="true"></div>
          <div class="task-list">
            <div><strong>当前：</strong>${escapeHtml(agent.currentTask || "待分配")}</div>
            <div><strong>下一步：</strong>${escapeHtml(agent.nextTask || agent.nextStep || "待分配")}</div>
          </div>
        </article>
      `
    )
    .join("");

  bindCapabilityToggles(container);
}

function renderTimeline(containerId, events) {
  const container = document.getElementById(containerId);
  container.innerHTML = events
    .map((event) => `<li>${escapeHtml(event)}</li>`)
    .join("");
}

function renderWorkflow(containerId, stages) {
  const container = document.getElementById(containerId);

  if (!container) {
    return;
  }

  // Mark the first non-terminal stage as active
  let foundActive = false;

  container.innerHTML = stages
    .map(
      (stage) => {
        const isActive = !foundActive && stage.status !== "已完成" && stage.status !== "已交付" && stage.status !== "终止";
        if (isActive) foundActive = true;
        const activeMark = isActive ? " 当前阶段" : "";
        return `
        <article class="workflow-card${isActive ? " workflow-active" : ""}">
          ${badge(stage.status)}
          ${isActive ? badge("当前阶段") : ""}
          <h3>${escapeHtml(stage.name)}</h3>
          <div class="workflow-meta">
            <div><strong>负责方：</strong>${escapeHtml(stage.owner)}</div>
            ${isActive ? `<div class="workflow-active-note"><strong>说明：</strong>${escapeHtml(stage.note)}</div>` : `<div><strong>说明：</strong>${escapeHtml(stage.note)}</div>`}
          </div>
        </article>
      `;
      }
    )
    .join("");
}

function bindCapabilityToggles(container) {
  container.querySelectorAll(".capability-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = container.querySelector(`#${button.dataset.target}`);

      if (!panel) {
        return;
      }

      const expanded = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", String(!expanded));
      panel.hidden = expanded;
    });
  });
}

function renderSessionTrigger(section, item) {
  const identity = escapeHtml(item.approvalId || item.taskId || item.title);
  const quickActions = getQuickActionsForItem(section, item);
  return `
    <div class="action-zone">
      <div class="card-actions">
        <div class="quick-actions">
          ${quickActions
            .map(
              (action) => `
                <button
                  type="button"
                  class="quick-action-button"
                  data-section="${escapeHtml(section)}"
                  data-id="${identity}"
                  data-action="${escapeHtml(action.key)}"
                >${escapeHtml(action.label)}</button>
              `
            )
            .join("")}
        </div>
        <button type="button" class="session-trigger" data-section="${escapeHtml(section)}" data-id="${identity}" aria-label="打开会话面板">
          <span class="session-trigger-bubble" aria-hidden="true">
            <span></span><span></span><span></span>
          </span>
        </button>
      </div>
      <div class="quick-action-feedback" data-section="${escapeHtml(section)}" data-id="${identity}" hidden></div>
    </div>
  `;
}

function bindQuickActions(containerId, section, items) {
  const container = document.getElementById(containerId);
  if (!container) {
    return;
  }

  container.querySelectorAll(".quick-action-button").forEach((button) => {
    button.addEventListener("click", async () => {
      const item = items.find((entry) => String(entry.approvalId || entry.taskId || entry.title) === button.dataset.id);
      const action = item ? getActionsForItem(section, item).find((entry) => entry.key === button.dataset.action) : null;
      const feedback = container.querySelector(`.quick-action-feedback[data-section="${section}"][data-id="${cssEscape(button.dataset.id)}"]`);

      if (!item || !action || !feedback) {
        return;
      }

      await performAction(section, item, action, feedback, 600);
    });
  });
}

function bindSessionTriggers(containerId, section, items) {
  const container = document.getElementById(containerId);
  if (!container) {
    return;
  }

  container.querySelectorAll(".session-trigger").forEach((button) => {
    button.addEventListener("click", () => {
      const item = items.find((entry) => String(entry.approvalId || entry.taskId || entry.title) === button.dataset.id);
      if (!item) {
        return;
      }
      openSessionDrawer(section, item, button);
    });
  });
}

function bindSessionChrome() {
  sessionBackdrop?.addEventListener("click", closeSessionDrawer);
  sessionClose?.addEventListener("click", closeSessionDrawer);
  sessionDiscuss?.addEventListener("click", async () => {
    await handleSessionTurn("discuss");
  });
  sessionAct?.addEventListener("click", async () => {
    await handleSessionTurn("act");
  });
  sessionCopy?.addEventListener("click", async () => {
    if (!sessionPrompt.value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(sessionPrompt.value);
      sessionFeedback.textContent = "当前会话输入已复制到剪贴板。";
    } catch {
      sessionFeedback.textContent = "复制失败，请手动复制输入框内容。";
    }
    sessionFeedback.hidden = false;
  });
  sessionSend?.addEventListener("click", async () => {
    await sendSessionPrompt();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && currentSession) {
      closeSessionDrawer();
    }
  });
}

function openSessionDrawer(section, item, trigger) {
  currentSession = {
    section,
    item,
    sourceRect: trigger?.getBoundingClientRect?.() || null,
    turns: buildInitialSessionTurns(section, item)
  };

  sessionTitle.textContent = item.title || item.name || "处理项";
  sessionSource.innerHTML = buildSessionSource(section, item);
  sessionPrompt.value = buildConversationPrompt(section, item, "discuss");
  renderSessionTranscript();
  renderSessionActions(section, item);
  if (sessionSend) {
    sessionSend.textContent = sessionSendLabel(section, item);
  }
  sessionFeedback.hidden = true;
  sessionFeedback.textContent = "";
  sessionBackdrop.hidden = false;
  sessionDrawer.hidden = false;
  document.body.classList.add("session-open");
}

function closeSessionDrawer() {
  sessionBackdrop.hidden = true;
  sessionDrawer.hidden = true;
  document.body.classList.remove("session-open");
  currentSession = null;
}

function buildSessionSource(section, item) {
  const labels = {
    approvals: "待审批",
    roadmap: "待补全环节",
    risks: "风险与阻塞"
  };

  const meta = [];
  meta.push(`来源：${labels[section] || section}`);
  if (item.taskId) {
    meta.push(`任务：${item.taskId}`);
  }
  if (item.approvalId) {
    meta.push(`审批：${item.approvalId}`);
  }
  if (item.priority || item.urgency) {
    meta.push(`优先级：${item.priority || item.urgency}`);
  }
  if (item.level) {
    meta.push(`级别：${item.level}`);
  }

  return meta.map((text) => `<span class="session-meta-chip">${escapeHtml(text)}</span>`).join("");
}

function buildConversationPrompt(section, item, mode) {
  if (section === "approvals") {
    const optionSummary = Array.isArray(item.options) && item.options.length
      ? `\n候选项：${item.options.map((entry) => entry.label).join(" / ")}`
      : "";
    return mode === "act"
      ? `请根据以下审批项直接推进处理：\n标题：${item.title}\n原因：${item.reason}\n负责人：${item.owner}${optionSummary}\n请给出下一步执行动作，并说明会改哪些状态数据。`
      : `请帮我讨论这个审批项怎么决策最稳妥：\n标题：${item.title}\n原因：${item.reason}\n负责人：${item.owner}${optionSummary}\n请给出可选方案、利弊、推荐结论和落地影响。`;
  }

  if (section === "roadmap") {
    return mode === "act"
      ? `请直接推进这个缺口：\n事项：${item.title}\n优先级：${item.priority}\n说明：${item.note}\n请输出第一步要创建的任务及执行路径。`
      : `请围绕这个缺口讨论方案：\n事项：${item.title}\n优先级：${item.priority}\n说明：${item.note}\n请给出拆解路径、依赖和推荐推进顺序。`;
  }

  return mode === "act"
    ? `请直接针对以下风险启动处置：\n风险：${item.title}\n影响：${item.impact}\n建议动作：${item.action}\n要求：给出立即动作、写回对象和验收标准。`
    : `请围绕以下风险讨论解决方案：\n风险：${item.title}\n影响：${item.impact}\n建议动作：${item.action}\n请给出根因分析、备选方案和推荐路线。`;
}

function renderSessionTranscript() {
  if (!currentSession || !sessionTranscript) {
    return;
  }

  sessionTranscript.innerHTML = currentSession.turns
    .map((turn) => `
      <div class="session-bubble ${escapeHtml(turn.className)}">
        <strong>${escapeHtml(turn.title)}</strong>
        <p>${escapeHtml(turn.text)}</p>
      </div>
    `)
    .join("");
  sessionTranscript.scrollTop = sessionTranscript.scrollHeight;
}

function buildInitialSessionTurns(section, item) {
  return [
    {
      className: "session-bubble-system",
      title: "背景",
      text: getSessionBackground(section, item)
    },
    {
      className: "session-bubble-assistant",
      title: "CoC",
      text: "会话已就绪。你可以直接改输入框内容，然后点“讨论方案”在这里继续对话；确定后再点下面的动作按钮做决策。"
    }
  ];
}

async function handleSessionTurn(mode) {
  if (!currentSession) {
    return;
  }

  const prompt = String(sessionPrompt?.value || "").trim() || buildConversationPrompt(currentSession.section, currentSession.item, mode);
  currentSession.turns.push({
    className: "session-bubble-user",
    title: "你",
    text: prompt
  });
  currentSession.turns.push({
    className: "session-bubble-assistant",
    title: "CoC",
    text: generateSessionReply(currentSession.section, currentSession.item, prompt, mode)
  });
  renderSessionTranscript();
  sessionPrompt.value = "";
  sessionPrompt.placeholder = mode === "act" ? "继续补充执行要求，或直接点击下方动作按钮。" : "继续追问、补充约束，或把结论整理后发送给 CoC。";
}

function generateSessionReply(section, item, prompt, mode) {
  if (section === "approvals") {
    return generateApprovalReply(item, prompt, mode);
  }

  if (section === "roadmap") {
    return mode === "act"
      ? `我建议先把“${item.title}”拆成一个可验证的首任务，并由 CoC 负责定义验收门。若你认可，可以直接点“创建任务草案”或“指派 CoC”。`
      : `这条缺口的核心是“${item.note}”。讨论时优先看依赖、验收标准和谁先开工；如果你已经倾向某条推进路径，我可以继续帮你压缩成一句执行结论。`;
  }

  return mode === "act"
    ? `这条风险适合先控影响面，再创建修复任务。若你已经接受当前建议，可以直接点“创建修复任务”或“转待审批”。`
    : `我建议先确认风险根因、影响范围和可接受代价，再决定是否立即处置。你也可以直接告诉我你更在意“快修”“稳妥”还是“最小改动”，我会按那个方向继续收敛。`;
}

function generateApprovalReply(item, prompt, mode) {
  const text = String(prompt || "").toLowerCase();
  const optionLabels = Array.isArray(item.options) ? item.options.map((entry) => entry.label).join(" / ") : "批准 / 驳回 / 暂缓";

  if (mode === "act") {
    return `可执行结论我先收敛成两步：1. 明确最终选项（当前候选：${optionLabels}）；2. 写回审批结果并更新后续接入路径。对这条 “${item.title}”，如果目标是长期统一接入，我更偏向“网关转发”；如果目标是最快打通链路，则偏向“直连 HTTP”。`;
  }

  if (text.includes("直连") || text.includes("http") || text.includes("快") || text.includes("先跑")) {
    return "如果你优先要的是最短路径、最快打通联调，那“直连 HTTP”更合适：实现简单、链路短、验证快。代价是后续鉴权、审计和统一治理会更分散。若你已经接受这个取舍，可以直接点“选 直连 HTTP”。";
  }

  if (text.includes("网关") || text.includes("审计") || text.includes("鉴权") || text.includes("统一") || text.includes("扩展")) {
    return "如果你优先考虑统一入口、鉴权审计和后续扩展，那“网关转发”更稳：后面接更多 Agent 也更整齐。代价是首轮实现会比直连多一层转发。若你认可这个方向，可以直接点“选 网关转发”。";
  }

  return `这条审批本质上是在“更快接通”与“更稳治理”之间做选择。我的默认建议是：**长期架构优先选“网关转发”**，因为 ADDH 后面还会继续扩 Agent；只有当你现在最看重“今天就先打通链路”时，才优先选“直连 HTTP”。你也可以告诉我你更在意“快”还是“稳”，我就按那个方向继续收敛。`;
}

function getSessionBackground(section, item) {
  if (section === "approvals") {
    return `审批项：${item.title}。原因：${item.reason}`;
  }

  if (section === "roadmap") {
    return `待补全环节：${item.title}。说明：${item.note}`;
  }

  return `风险：${item.title}。影响：${item.impact}。建议动作：${item.action}`;
}

function renderSessionActions(section, item) {
  sessionActions.innerHTML = getActionsForItem(section, item)
    .map((action) => `<button type="button" class="session-action-chip" data-action="${escapeHtml(action.key)}">${escapeHtml(action.label)}</button>`)
    .join("");

  sessionActions.querySelectorAll(".session-action-chip").forEach((button) => {
    button.addEventListener("click", async () => {
      const action = getActionsForItem(section, item).find((entry) => entry.key === button.dataset.action);
      if (!action) {
        return;
      }
      performAction(section, item, action, sessionFeedback, 700);
    });
  });
}

function sessionSendLabel(section, item) {
  if (section === "approvals") {
    return "发送给 CoC";
  }

  if (section === "roadmap") {
    return "下发给 CoC";
  }

  return "发送给 CoC";
}

async function sendSessionPrompt() {
  if (!currentSession) {
    return;
  }

  const prompt = String(sessionPrompt?.value || "").trim();
  if (!prompt) {
    sessionFeedback.textContent = "当前输入为空，无法发送。";
    sessionFeedback.hidden = false;
    return;
  }

  try {
    const response = await fetch("/api/mailbox/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Dashboard 看板",
        to: "CoC",
        priority: normalizeSessionPriority(currentSession.item),
        subject: buildSessionSubject(currentSession.section, currentSession.item),
        body: prompt,
        kind: "note",
        source: "dashboard-session"
      })
    });

    if (!response.ok) {
      throw new Error("Mailbox API unavailable");
    }

    const result = await response.json();
    sessionFeedback.textContent = result.message || "已发送到 Mailbox。";
    sessionFeedback.hidden = false;
    refreshMailboxOverview(false);
  } catch {
    sessionFeedback.textContent = "发送失败，当前无法连接 Mailbox。";
    sessionFeedback.hidden = false;
  }
}

function buildSessionSubject(section, item) {
  const labels = {
    approvals: "approval",
    roadmap: "roadmap",
    risks: "risk"
  };
  return `${labels[section] || "session"}-${item.approvalId || item.taskId || "note"}`;
}

function normalizeSessionPriority(item) {
  const value = String(item.priority || item.urgency || "P2").toUpperCase();
  if (["P0", "P1", "P2", "P3"].includes(value)) {
    return value;
  }
  if (value === "高") {
    return "P1";
  }
  if (value === "中") {
    return "P2";
  }
  return "P3";
}

async function performAction(section, item, action, feedback, reloadDelay = 0) {
  if (action.mode === "navigate") {
    const url = new URL(action.href, window.location.href);
    window.location.href = url.toString();
    return;
  }

  if (action.mode === "api") {
    try {
      const result = await executeCockpitAction(section, action.key, item);
      feedback.textContent = result.message;
      feedback.hidden = false;

      // Live state writeback: update approval badge and pending count without reload
      if (result.newStatus) {
        updateApprovalStatusInPlace(item.approvalId, result.newStatus);
        updatePendingApprovalsCount();
      }

      showActionToast(result.message);
      if (reloadDelay > 0) {
        window.setTimeout(() => window.location.reload(), reloadDelay);
      }
    } catch {
      feedback.textContent = "当前没有连上动作执行层，已回退为建议模式。";
      feedback.hidden = false;
      showActionToast("动作执行层未连接，已回退为复制模式。", "warn");
    }
    return;
  }

  let message = action.preview;
  if (action.copyText) {
    try {
      await navigator.clipboard.writeText(action.copyText);
      message = `${action.preview} 已复制到剪贴板。`;
    } catch {
      message = `${action.preview}（复制失败，可手动复制会话输入框中的提示词）`;
    }
  }

  feedback.textContent = message;
  feedback.hidden = false;
  showActionToast(message);
}

function showActionToast(message, type = "ok") {
  let toast = document.getElementById("actionToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "actionToast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.className = `action-toast action-toast-${type}`;
  toast.textContent = message;
  toast.hidden = false;
  // Force reflow for animation restart
  void toast.offsetWidth;
  if (toast._timer) clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 4000);
}

function updateApprovalStatusInPlace(approvalId, newStatus) {
  const badgeEl = document.querySelector(
    `#approvals article[data-approval-id="${CSS.escape(approvalId)}"] .item-header .badge`
  );
  if (badgeEl) {
    badgeEl.className = `badge ${badgeClassForStatus(newStatus)}`;
    badgeEl.textContent = newStatus;
  }
  // Update local state
  const approval = state.approvals?.find((a) => a.approvalId === approvalId);
  if (approval) {
    approval.status = newStatus;
  }
}

function badgeClassForStatus(status) {
  const s = String(status);
  if (["已批准", "已完成", "已交付", "可用"].includes(s)) return "status-good";
  if (["已驳回", "失败", "阻塞", "严重"].includes(s)) return "status-bad";
  if (["待审批", "处理中", "进行中", "待处理"].includes(s)) return "status-warn";
  return "status-ok";
}

function updatePendingApprovalsCount() {
  const pending = (state.approvals || []).filter(
    (a) => !["已批准", "已驳回", "已完成"].includes(a.status)
  ).length;
  // Update overview card
  const btn = document.querySelector("#overviewCards .metric-value-button");
  if (btn && btn.closest(".metric-card")?.querySelector("span")?.textContent?.includes("待审批")) {
    btn.textContent = String(pending);
  }
  // Update portfolio count in memory
  if (state.portfolio) {
    state.portfolio.waitingApprovals = pending;
  }
}

function getQuickActionsForItem(section, item) {
  const quickKeys = {
    approvals: item.options?.length ? item.options.map((entry) => `option-${entry.key}`).concat(["later"]) : ["approve", "reject", "later"],
    roadmap: ["create-task", "assign-coc", "queue-approval"],
    risks: ["fix-task", "to-approval", "view-logs"]
  };

  const allowed = new Set(quickKeys[section] || []);
  return getActionsForItem(section, item).filter((action) => allowed.has(action.key));
}

function getActionsForItem(section, item) {
  if (section === "approvals") {
    const optionActions = Array.isArray(item.options)
      ? item.options.map((option) => ({
          key: `option-${option.key}`,
          label: `选 ${option.label}`,
          preview: `将该审批直接定为：${option.label}。`,
          copyText: `审批决定：${option.label}\napprovalId: ${item.approvalId}\ntaskId: ${item.taskId}\n说明：${option.note || `确认采用 ${option.label}。`}`,
          mode: "api"
        }))
      : [];

      return [
      ...optionActions,
      {
        key: "approve",
        label: "批准建议",
        preview: "建议批准并推进对应任务到下一阶段。",
        copyText: `审批决定：批准\napprovalId: ${item.approvalId}\ntaskId: ${item.taskId}\n说明：同意进入下一阶段。`,
        mode: "api"
      },
      {
        key: "reject",
        label: "驳回建议",
        preview: "建议驳回并要求补充信息或调整方案。",
        copyText: `审批决定：驳回\napprovalId: ${item.approvalId}\ntaskId: ${item.taskId}\n说明：请补充必要信息后重新提交。`,
        mode: "api"
      },
      {
        key: "later",
        label: "稍后处理",
        preview: "建议保留在审批队列，等待你后续决策。",
        copyText: `审批决定：稍后处理\napprovalId: ${item.approvalId}\ntaskId: ${item.taskId}\n说明：暂缓，保留在审批队列。`,
        mode: "api"
      }
    ];
  }

  if (section === "roadmap") {
    return [
      {
        key: "create-task",
        label: "创建任务草案",
        preview: "已经准备好一份任务草案，适合直接下发。",
        copyText: `任务标题：${item.title}\n优先级：${item.priority}\n目标：${item.note}\n预期：完成该缺口的首个可验证版本。`,
        mode: "api"
      },
      {
        key: "assign-coc",
        label: "指派 CoC",
        preview: "建议先由 CoC 做拆解、设计和验收门定义。",
        copyText: `指派对象：CoC\n事项：${item.title}\n原因：${item.note}\n输出：拆解方案、执行路径、验收标准。`,
        mode: "api"
      },
      {
        key: "queue-approval",
        label: "加入审批",
        preview: "建议把这条缺口加入正式审批队列。",
        copyText: `approval draft\n标题：确认推进 ${item.title}\n优先级：${item.priority}\n原因：${item.note}`,
        mode: "api"
      }
    ];
  }

  const query = encodeURIComponent(item.title);
  return [
      {
        key: "fix-task",
        label: "创建修复任务",
        preview: "已经准备好一份修复任务草案。",
        copyText: `风险修复任务：${item.title}\n影响：${item.impact}\n建议动作：${item.action}\n目标：消除该风险或将其降级。`,
        mode: "api"
      },
      {
        key: "to-approval",
        label: "转待审批",
        preview: "建议把该风险升级成待审批事项。",
        copyText: `approval draft\n标题：处理风险 ${item.title}\n优先级：高\n原因：${item.impact}\n建议：${item.action}`,
        mode: "api"
      },
    {
      key: "ask-coc",
      label: "问 CoC 方案",
      preview: "已经复制一份面向 CoC 的讨论提示词。",
      copyText: `请围绕以下风险讨论解决方案：\n风险：${item.title}\n影响：${item.impact}\n当前建议动作：${item.action}\n请给出：1. 根因分析 2. 可选方案 3. 推荐方案 4. 风险与代价。`
    },
    {
      key: "start-coc",
      label: "让 CoC 启动处置",
      preview: "已经复制一份面向 CoC 的处置提示词。",
      copyText: `请直接针对以下风险启动处置：\n风险：${item.title}\n影响：${item.impact}\n当前建议动作：${item.action}\n要求：1. 创建执行任务 2. 说明将修改哪些数据或脚本 3. 更新看板与日志。`
    },
    {
      key: "view-logs",
      label: "查看日志",
      preview: "跳转到日志看板并按这条风险检索。",
      mode: "navigate",
      href: `logs.html?q=${query}`
    }
  ];
}

function badge(text) {
  const lower = String(text).toLowerCase();
  let cls = "status-ok";

  if (["高"].includes(text)) {
    cls = "status-high";
  }

  if (["中", "待接入", "待配置", "待开始", "搭建中", "待任务"].includes(text) || lower.includes("wait")) {
    cls = "status-warn";
  }

  if (["低"].includes(text)) {
    cls = "status-low";
  }

  if (["已就绪"].includes(text)) {
    cls = "status-good";
  }

  if (["阻塞", "失败", "严重"].includes(text) || lower.includes("block")) {
    cls = "status-bad";
  }

  if (["已完成", "已交付", "可用"].includes(text)) {
    cls = "status-good";
  }

  return `<span class="badge ${cls}">${escapeHtml(String(text))}</span>`;
}

function priorityDot(priority) {
  const normalized = String(priority || "P3").toUpperCase();
  const cls = {
    P0: "priority-p0",
    P1: "priority-p1",
    P2: "priority-p2",
    P3: "priority-p3"
  }[normalized] || "priority-p3";

  return `<span class="priority-dot ${cls}"><span class="priority-dot-core"></span>${escapeHtml(normalized)}</span>`;
}

function cssEscape(value) {
  if (window.CSS?.escape) {
    return window.CSS.escape(value);
  }

  return String(value).replace(/["\\]/g, "\\$&");
}

async function executeCockpitAction(section, action, item) {
  const response = await fetch("/api/cockpit-action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ section, action, item })
  });

  if (!response.ok) {
    throw new Error("Action API unavailable");
  }

  return response.json();
}

async function initMailboxPolling() {
  await refreshMailboxOverview(true);
  window.setInterval(() => {
    refreshMailboxOverview(false);
  }, mailboxPollIntervalMs);
}

function bindMailboxActions() {
  if (openPassportInVscodeButton) {
    openPassportInVscodeButton.addEventListener("click", async () => {
      await triggerMailboxAction("/api/demo/open-passport-vscode", {}, "正在打开 VS Code 通关文牒…");
    });
  }

  if (ensureMailboxWatchersButton) {
    ensureMailboxWatchersButton.addEventListener("click", async () => {
      await triggerMailboxAction("/api/mailbox/ensure-watchers", {}, "正在启动 Agent 自动签收…", true);
    });
  }
}

async function refreshMailboxOverview(isStartup) {
  try {
    const params = new URLSearchParams({ agent: mailboxDashboardAgentId });
    if (!isStartup && mailboxCursor) {
      params.set("cursor", String(mailboxCursor));
    }

    const pollResponse = await fetch(`/api/mailbox/poll?${params.toString()}`);
    if (pollResponse.ok) {
      const poll = await pollResponse.json();
      mailboxCursor = Math.max(mailboxCursor, poll.nextCursor || 0);
    }

    const overviewResponse = await fetch("/api/mailbox/overview");
    if (!overviewResponse.ok) {
      throw new Error("Mailbox overview unavailable");
    }

    const overview = await overviewResponse.json();
    renderMailboxOverview(overview);
  } catch {
    renderMailboxFailure();
  }
}

function renderMailboxOverview(overview) {
  if (!mailboxSummary || !mailboxMessages) {
    return;
  }

  const countsByAgent = overview.summary?.countsByAgent || {};
  const messages = overview.messages || [];
  const totalPending = overview.summary?.totalPendingReceipts || 0;

  if (mailboxChip) {
    mailboxChip.textContent = `离线消息：${totalPending}`;
  }

  const summaryItems = Object.entries(countsByAgent)
    .filter(([, entry]) => (entry.unread || entry.new || entry.delivered) > 0)
    .map(([agentId, entry]) => `
      <article class="mailbox-stat">
        <strong>${escapeHtml(entry.name || mailboxAgentName(agentId))}</strong>
        <span>未签收 ${escapeHtml(String(entry.unread))}</span>
      </article>
    `)
    .join("");

  mailboxSummary.innerHTML = summaryItems || `<div class="mailbox-empty">当前没有待签收的离线消息。</div>`;

  if (!messages.length) {
    mailboxMessages.innerHTML = `<div class="mailbox-empty">暂无活动中的离线消息。</div>`;
    return;
  }

  mailboxMessages.innerHTML = messages
    .map((message) => renderMailboxMessage(message))
    .join("");

  mailboxMessages.querySelectorAll(".mailbox-ack-button").forEach((button) => {
    button.addEventListener("click", () => acknowledgeMailboxMessage(button.dataset.messageId));
  });
  mailboxMessages.querySelectorAll(".mailbox-open-vscode-button").forEach((button) => {
    button.addEventListener("click", async () => {
      await triggerMailboxAction(
        "/api/demo/open-passport-vscode",
        { messageId: button.dataset.messageId },
        "正在打开 VS Code 通关文牒…"
      );
    });
  });
}

function renderMailboxMessage(message) {
  const title = message.subject ? `#${message.subject}` : shorten(message.body, 36);
  const dashboardReceipt = (message.receipts || []).find((receipt) => receipt.agentId === mailboxDashboardAgentId && receipt.status !== "acknowledged");
  const passportAction = isPassportMailboxMessage(message)
    ? `<button type="button" class="quick-action-button mailbox-open-vscode-button" data-message-id="${escapeHtml(message.messageId)}">在 VS Code 中查看</button>`
    : "";
  const receipts = (message.receipts || [])
    .map((receipt) => `<span class="receipt-badge receipt-${escapeHtml(receipt.status)}">${escapeHtml(mailboxAgentName(receipt.agentId))} · ${escapeHtml(receiptStatusLabel(receipt.status))}</span>`)
    .join("");

  return `
    <article class="item mailbox-item">
      <div class="item-header">
        <h3>${escapeHtml(title)}</h3>
        ${priorityDot(message.priority)}
      </div>
      <p>${escapeHtml(message.body)}</p>
      <div class="mailbox-meta">
        <span>发件人：${escapeHtml(message.from)}</span>
        <span>发送时间：${escapeHtml(message.createdAt)}</span>
        <span>投递：${escapeHtml(message.to)}</span>
      </div>
      <div class="mailbox-receipts">${receipts}</div>
      ${(dashboardReceipt || passportAction) ? `
        <div class="action-zone">
          <div class="quick-actions">
            ${passportAction}
            ${dashboardReceipt ? `<button type="button" class="quick-action-button mailbox-ack-button" data-message-id="${escapeHtml(message.messageId)}">标记看板已签收</button>` : ""}
          </div>
        </div>
      ` : ""}
    </article>
  `;
}

async function acknowledgeMailboxMessage(messageId) {
  try {
    const response = await fetch("/api/mailbox/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId: mailboxDashboardAgentId,
        messageIds: [messageId]
      })
    });

    if (!response.ok) {
      throw new Error("Mailbox ack failed");
    }

    await refreshMailboxOverview(true);
  } catch {
    renderMailboxFailure("离线消息签收失败，请稍后重试。");
  }
}

function renderMailboxFailure(message = "离线消息暂时无法同步。") {
  if (mailboxChip) {
    mailboxChip.textContent = "离线消息：同步失败";
  }
  if (mailboxSummary) {
    mailboxSummary.innerHTML = `<div class="mailbox-empty">${escapeHtml(message)}</div>`;
  }
  if (mailboxMessages) {
    mailboxMessages.innerHTML = "";
  }
}

async function triggerMailboxAction(url, body, pendingMessage, refreshAfter = false) {
  if (mailboxActionsFeedback) {
    mailboxActionsFeedback.textContent = pendingMessage;
    mailboxActionsFeedback.hidden = false;
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      throw new Error(result.message || "Mailbox action failed");
    }

    if (mailboxActionsFeedback) {
      mailboxActionsFeedback.textContent = result.message || "操作已完成。";
      mailboxActionsFeedback.hidden = false;
    }

    if (refreshAfter) {
      await refreshMailboxOverview(true);
    }
  } catch (error) {
    if (mailboxActionsFeedback) {
      mailboxActionsFeedback.textContent = error.message || "操作失败，请稍后重试。";
      mailboxActionsFeedback.hidden = false;
    }
  }
}

function mailboxAgentName(agentId) {
  if (mailboxAgentDisplay[agentId]) {
    return mailboxAgentDisplay[agentId];
  }

  const agent = (state.agents || []).find((entry) => entry.id === agentId);
  return agent?.name || agentId;
}

function receiptStatusLabel(status) {
  return {
    new: "未签收",
    delivered: "已送达",
    acknowledged: "已签收"
  }[status] || status;
}

function isPassportMailboxMessage(message) {
  const subject = String(message.subject || "").toLowerCase();
  const body = String(message.bodyRaw || message.body || "");
  return subject.includes("passport-demo") || body.includes("通关文牒");
}

function renderTicker(items) {
  const normalized = items.map(normalizeTickerItem).filter((item) => item.text);
  const segment = normalized
    .map(
      (item, index) => `
        <button
          type="button"
          class="ticker-item"
          data-index="${index}"
          title="${escapeHtml(item.eventId ? "查看对应日志" : item.text)}"
        >${escapeHtml(item.text)}</button>
      `
    )
    .join('<span class="ticker-separator" aria-hidden="true">·</span>');

  if (!segment) {
    return "";
  }

  return `
    <div class="goal-segment">
      ${segment}
    </div>
    <div class="goal-segment" aria-hidden="true">
      ${segment}
    </div>
  `;
}

function bindTickerInteractions(banner, track, items) {
  const normalized = items.map(normalizeTickerItem);

  if (!banner || !track) {
    return;
  }

  banner.addEventListener("mouseenter", () => {
    banner.classList.add("is-hovering");
  });

  banner.addEventListener("mouseleave", () => {
    banner.classList.remove("is-hovering");
    hideTickerPreview();
  });

  track.querySelectorAll(".ticker-item").forEach((button) => {
    const item = normalized[Number(button.dataset.index)];

    button.addEventListener("mouseenter", () => {
      banner.classList.add("is-hovering");
      showTickerPreview(item);
    });

    button.addEventListener("focus", () => {
      banner.classList.add("is-hovering");
      showTickerPreview(item);
    });

    button.addEventListener("blur", () => {
      hideTickerPreview();
    });

    button.addEventListener("click", () => {
      const event = findAuditEvent(item);

      if (!event && !item.taskId) {
        return;
      }

      const url = new URL("logs.html", window.location.href);
      if (item.taskId) {
        url.searchParams.set("taskId", item.taskId);
      }
      if (event?.eventId) {
        url.searchParams.set("eventId", event.eventId);
      }
      window.location.href = url.toString();
    });
  });
}

function initTickerMarquee(banner, track) {
  if (!banner || !track) {
    return;
  }

  const state = {
    offset: 0,
    currentSpeed: 92,
    targetSpeed: 92,
    baseSpeed: 92,
    hoverSpeed: 34,
    segmentWidth: 0,
    lastTime: 0
  };

  const measure = () => {
    const segment = track.querySelector(".goal-segment");
    const gap = Number.parseFloat(window.getComputedStyle(track).gap || "0");
    state.segmentWidth = segment ? segment.offsetWidth + gap : 0;
    track.style.transform = `translateX(${state.offset}px)`;
  };

  const animate = (time) => {
    if (!state.lastTime) {
      state.lastTime = time;
    }

    const delta = time - state.lastTime;
    state.lastTime = time;
    state.currentSpeed += (state.targetSpeed - state.currentSpeed) * 0.08;
    state.offset -= (state.currentSpeed * delta) / 1000;

    if (state.segmentWidth > 0 && Math.abs(state.offset) >= state.segmentWidth) {
      state.offset += state.segmentWidth;
    }

    track.style.transform = `translateX(${state.offset}px)`;
    window.requestAnimationFrame(animate);
  };

  banner.addEventListener("mouseenter", () => {
    state.targetSpeed = state.hoverSpeed;
  });

  banner.addEventListener("mouseleave", () => {
    state.targetSpeed = state.baseSpeed;
  });

  window.addEventListener("resize", measure);
  measure();
  window.requestAnimationFrame(animate);
}

function showTickerPreview(item) {
  if (!tickerPreview) {
    return;
  }

  const event = findAuditEvent(item);

  if (!event) {
    tickerPreview.innerHTML = `
      <strong>${escapeHtml(item.text || "滚动信息")}</strong>
      <p>这条信息目前没有绑定具体日志事件。</p>
    `;
    tickerPreview.hidden = false;
    return;
  }

  tickerPreview.innerHTML = `
    <strong>${escapeHtml(event.summary)}</strong>
    <p>${escapeHtml(event.detail)}</p>
    <div class="ticker-preview-meta">
      ${escapeHtml(event.timestamp)} · ${escapeHtml(event.actor)} · ${escapeHtml(event.stage)} · 任务 ${escapeHtml(event.taskId)}
    </div>
  `;
  tickerPreview.hidden = false;
}

function hideTickerPreview() {
  if (tickerPreview) {
    tickerPreview.hidden = true;
  }
}

function findAuditEvent(item) {
  if (!item) {
    return null;
  }

  if (item.eventId) {
    const exact = auditEvents.find((event) => event.eventId === item.eventId);
    if (exact) {
      return exact;
    }
  }

  return auditEvents.find(
    (event) =>
      (!item.taskId || event.taskId === item.taskId) &&
      (!item.actor || event.actor === item.actor) &&
      (!item.stage || event.stage === item.stage)
  ) || null;
}

function normalizeTickerItem(item) {
  if (typeof item === "string") {
    return { text: formatTickerLabel(item) };
  }

  if (!item) {
    return { text: "" };
  }

  return {
    ...item,
    text: formatTickerLabel(item.text || "")
  };
}

function formatTickerLabel(text) {
  return String(text || "")
    .replace("【任务启动】", "【▶ 启】")
    .replace("【任务完成】", "【☑ 成】")
    .replace("【任务阻塞】", "【⚠ 阻】")
    .replace("【待复核】", "【👀 复】")
    .replace("【离线消息】", "【✉ 离】")
    .replace("【驾驶舱动作】", "【🎛 动】");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function shorten(value, limit) {
  const text = String(value || "");
  return text.length > limit ? `${text.slice(0, Math.max(0, limit - 1))}…` : text;
}
