const dbName = "ai-dev-hq-library";
const storeName = "documents";
let db;
let records = [];

const uploadForm = document.getElementById("uploadForm");
const projectInput = document.getElementById("projectInput");
const purposeInput = document.getElementById("purposeInput");
const notesInput = document.getElementById("notesInput");
const filesInput = document.getElementById("filesInput");
const filterProject = document.getElementById("filterProject");
const filterType = document.getElementById("filterType");
const filterPurpose = document.getElementById("filterPurpose");
const filterSearch = document.getElementById("filterLibrarySearch");
const exportCatalogButton = document.getElementById("exportCatalog");

openDatabase().then(loadRecords);

uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const files = [...filesInput.files];
  if (!files.length) {
    alert("请先选择至少一个文件。");
    return;
  }

  const project = projectInput.value.trim() || "未命名项目";
  const purpose = purposeInput.value.trim() || "未注明用途";
  const notes = notesInput.value.trim();

  for (const file of files) {
    await addRecord({
      project,
      purpose,
      notes,
      name: file.name,
      size: file.size,
      mimeType: file.type || "unknown",
      typeLabel: deriveTypeLabel(file),
      uploadedAt: new Date().toISOString(),
      blob: file
    });
  }

  uploadForm.reset();
  await loadRecords();
});

[filterProject, filterType, filterPurpose, filterSearch].forEach((element) => {
  element.addEventListener("input", render);
  element.addEventListener("change", render);
});

exportCatalogButton.addEventListener("click", () => {
  const data = getFilteredRecords().map(stripBlob);
  downloadJson("knowledge-library-catalog.json", data);
});

async function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName, { keyPath: "id", autoIncrement: true });
      }
    };

    request.onsuccess = () => {
      db = request.result;
      resolve();
    };

    request.onerror = () => reject(request.error);
  });
}

async function addRecord(record) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).add(record);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

async function loadRecords() {
  records = await new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
    request.onerror = () => reject(request.error);
  });

  populateFilters();
  render();
}

function render() {
  const current = getFilteredRecords();
  renderMetrics(current);
  renderList(current);
}

function renderMetrics(items) {
  const container = document.getElementById("libraryMetrics");
  const metrics = [
    { label: "当前资料数", value: items.length, className: "metric-compact" },
    { label: "涉及项目", value: new Set(items.map((item) => item.project)).size, className: "metric-compact" },
    { label: "资料类型", value: new Set(items.map((item) => item.typeLabel)).size, className: "metric-compact" },
    { label: "用途分类", value: new Set(items.map((item) => item.purpose)).size, className: "metric-compact" },
    { label: "当前筛选摘要", value: buildSummary(items), className: "metric-feature" }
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

function renderList(items) {
  const container = document.getElementById("libraryList");

  if (!items.length) {
    container.innerHTML = `<div class="empty-state">当前还没有资料，或者筛选后没有结果。</div>`;
    return;
  }

  container.innerHTML = items
    .map(
      (item) => `
        <article class="library-card">
          <div class="library-card-head">
            <div>
              <span class="badge status-neutral">${escapeHtml(item.typeLabel)}</span>
              <h3>${escapeHtml(item.name)}</h3>
            </div>
            <div class="library-meta">
              <span class="badge status-neutral">${escapeHtml(item.project)}</span>
              <span class="badge status-neutral">${escapeHtml(item.purpose)}</span>
            </div>
          </div>
          <p>${escapeHtml(item.notes || "未填写备注。")}</p>
          <p><strong>上传时间：</strong>${escapeHtml(formatDate(item.uploadedAt))} &nbsp;|&nbsp; <strong>大小：</strong>${escapeHtml(formatSize(item.size))}</p>
          <div class="library-card-actions">
            <button class="secondary-button" type="button" data-action="download" data-id="${item.id}">下载</button>
            <button class="secondary-button" type="button" data-action="delete" data-id="${item.id}">删除</button>
          </div>
        </article>
      `
    )
    .join("");

  container.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", handleListAction);
  });
}

function populateFilters() {
  populateSelect(filterProject, getOptions(records, "project"), "全部项目");
  populateSelect(filterType, getOptions(records, "typeLabel"), "全部类型");
  populateSelect(filterPurpose, getOptions(records, "purpose"), "全部用途");
}

function getFilteredRecords() {
  const search = filterSearch.value.trim().toLowerCase();

  return records.filter((record) => {
    const matchesProject = !filterProject.value || record.project === filterProject.value;
    const matchesType = !filterType.value || record.typeLabel === filterType.value;
    const matchesPurpose = !filterPurpose.value || record.purpose === filterPurpose.value;
    const haystack = [record.name, record.project, record.purpose, record.notes, record.typeLabel].join(" ").toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    return matchesProject && matchesType && matchesPurpose && matchesSearch;
  });
}

async function handleListAction(event) {
  const { action, id } = event.currentTarget.dataset;
  const numericId = Number(id);
  const record = records.find((item) => item.id === numericId);

  if (!record) {
    return;
  }

  if (action === "download") {
    downloadBlob(record);
    return;
  }

  if (action === "delete") {
    await deleteRecord(numericId);
    await loadRecords();
  }
}

async function deleteRecord(id) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function downloadBlob(record) {
  const url = URL.createObjectURL(record.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = record.name;
  link.click();
  URL.revokeObjectURL(url);
}

function populateSelect(select, options, allLabel) {
  const currentValue = select.value;
  select.innerHTML = [`<option value="">${allLabel}</option>`]
    .concat(options.map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`))
    .join("");

  if (options.includes(currentValue)) {
    select.value = currentValue;
  }
}

function getOptions(items, field) {
  return [...new Set(items.map((item) => item[field]).filter(Boolean))].sort();
}

function deriveTypeLabel(file) {
  if (file.type.startsWith("image/")) {
    return "图片";
  }
  if (file.type.startsWith("video/")) {
    return "视频";
  }
  if (file.type.startsWith("audio/")) {
    return "音频";
  }

  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  const map = {
    pdf: "PDF",
    doc: "Word",
    docx: "Word",
    xls: "Excel",
    xlsx: "Excel",
    csv: "数据表",
    txt: "文本",
    md: "Markdown",
    json: "JSON",
    zip: "压缩包"
  };

  return map[extension] || "其他文件";
}

function buildSummary(items) {
  if (!items.length) {
    return "当前筛选条件下还没有资料。";
  }

  const projects = [...new Set(items.map((item) => item.project))].join("、");
  return `已整理 ${items.length} 份资料，涉及 ${projects} 等项目。`;
}

function stripBlob(record) {
  const { blob, ...rest } = record;
  return rest;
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

function formatSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
