const logState = window.HQ_AUDIT_LOG || { events: [] };
const allEvents = logState.events.slice().sort((a, b) => b.timestamp.localeCompare(a.timestamp));
const pageParams = new URLSearchParams(window.location.search);
const requestedTaskId = pageParams.get("taskId");
const requestedEventId = pageParams.get("eventId");
const requestedQuery = pageParams.get("q");

const filters = {
  category: document.getElementById("filterCategory"),
  actor: document.getElementById("filterActor"),
  stage: document.getElementById("filterStage"),
  level: document.getElementById("filterLevel"),
  search: document.getElementById("filterSearch")
};

populateSelect(filters.category, getOptions("category"), "全部类别");
populateSelect(filters.actor, getOptions("actor"), "全部角色");
populateSelect(filters.stage, getOptions("stage"), "全部阶段");
populateSelect(filters.level, getOptions("level"), "全部级别");

Object.values(filters).forEach((element) => {
  element.addEventListener("input", render);
  element.addEventListener("change", render);
});

document.getElementById("exportLogs").addEventListener("click", () => {
  const current = getFilteredEvents();
  downloadJson("hq-logs-export.json", current);
});

if (requestedTaskId) {
  filters.search.value = requestedTaskId;
} else if (requestedQuery) {
  filters.search.value = requestedQuery;
}

render();

function render() {
  const filtered = getFilteredEvents();
  renderMetrics(filtered);
  renderList(filtered);
}

function getFilteredEvents() {
  const search = filters.search.value.trim().toLowerCase();

  return allEvents.filter((event) => {
    const matchesCategory = !filters.category.value || event.category === filters.category.value;
    const matchesActor = !filters.actor.value || event.actor === filters.actor.value;
    const matchesStage = !filters.stage.value || event.stage === filters.stage.value;
    const matchesLevel = !filters.level.value || event.level === filters.level.value;
    const haystack = [
      event.summary,
      event.detail,
      event.taskId,
      ...(event.tags || [])
    ]
      .join(" ")
      .toLowerCase();
    const matchesSearch = !search || haystack.includes(search);

    return matchesCategory && matchesActor && matchesStage && matchesLevel && matchesSearch;
  });
}

function renderMetrics(events) {
  const container = document.getElementById("logMetrics");
  const metrics = [
    { label: "当前日志条数", value: events.length, className: "metric-compact" },
    { label: "信息级", value: events.filter((event) => event.level === "info").length, className: "metric-compact" },
    { label: "警告级", value: events.filter((event) => event.level === "warn").length, className: "metric-compact" },
    { label: "涉及任务", value: new Set(events.map((event) => event.taskId)).size, className: "metric-compact" },
    { label: "当前筛选摘要", value: buildSummary(events), className: "metric-feature" }
  ];

  container.innerHTML = metrics
    .map(
      (metric) => `
        <article class="metric-card ${metric.className}">
          <span>${escapeHtml(metric.label)}</span>
          <strong>${escapeHtml(String(metric.value))}</strong>
        </article>
      `
    )
    .join("");
}

function renderList(events) {
  const container = document.getElementById("logList");

  if (!events.length) {
    container.innerHTML = `<div class="empty-state">当前筛选条件下没有日志。</div>`;
    return;
  }

  container.innerHTML = events
    .map(
      (event) => `
        <article class="log-card${event.eventId === requestedEventId ? " is-focused" : ""}" data-event-id="${escapeHtml(event.eventId || "")}">
          <div class="log-card-head">
            <div>
              ${badge(event.level)}
              <h3>${escapeHtml(event.summary)}</h3>
            </div>
            <div class="log-meta">
              <span class="badge status-neutral">${escapeHtml(event.category)}</span>
              <span class="badge status-neutral">${escapeHtml(event.actor)}</span>
              <span class="badge status-neutral">${escapeHtml(event.stage)}</span>
            </div>
          </div>
          <p>${escapeHtml(event.detail)}</p>
          <div class="log-meta-line">
            <strong>任务：</strong>${escapeHtml(event.taskId)} &nbsp;|&nbsp;
            <strong>时间：</strong>${escapeHtml(event.timestamp)} &nbsp;|&nbsp;
            <strong>标签：</strong>${escapeHtml((event.tags || []).join(", "))}
          </div>
        </article>
      `
    )
    .join("");

  focusRequestedEvent();
}

function populateSelect(select, options, allLabel) {
  select.innerHTML = [`<option value="">${allLabel}</option>`]
    .concat(options.map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`))
    .join("");
}

function getOptions(field) {
  return [...new Set(allEvents.map((event) => event[field]).filter(Boolean))].sort();
}

function buildSummary(events) {
  if (!events.length) {
    return "当前没有符合条件的日志。";
  }

  const categories = [...new Set(events.map((event) => event.category))].join("、");
  return `当前共筛到 ${events.length} 条日志，覆盖 ${categories} 等类别。`;
}

function badge(level) {
  const cls = level === "warn" ? "status-warn" : level === "error" ? "status-bad" : "status-neutral";
  return `<span class="badge ${cls}">${escapeHtml(level.toUpperCase())}</span>`;
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function focusRequestedEvent() {
  if (!requestedEventId) {
    return;
  }

  const card = document.querySelector(`.log-card[data-event-id="${CSS.escape(requestedEventId)}"]`);
  if (!card) {
    return;
  }

  card.scrollIntoView({ behavior: "smooth", block: "center" });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
