/**
 * backup-dashboard.js
 * 备份 dashboard 前端文件 + hub 核心状态文件
 * 用法：
 *   node backup-dashboard.js [--reason <描述>]
 *
 * 备份存放于 <project-root>/_dashboard-backups/<timestamp>-<reason>/
 *
 * 快照结构：
 *   _dashboard-backups/
 *     20260419-063738-phase0-before-start/
 *       dashboard/index.html
 *       dashboard/app.js
 *       ...
 *       manifest.json
 *     latest.json  ← 指向最新快照
 */

const fs = require("fs");
const path = require("path");

// 相对于项目根（ai-dev-hq/）的路径
const TRACKED_FILES = [
  "dashboard/index.html",
  "dashboard/app.js",
  "dashboard/styles.css",
  "dashboard/server.js",
  "dashboard/logs.html",
  "dashboard/logs.css",
  "dashboard/logs.js",
  "hub/state.js",
  "hub/tasks.json",
  "hub/approvals.json",
  "hub/mailbox.json",
  "hub/audit-log.json",
  "hub/audit-log.js"
];

const MAX_SNAPSHOTS = 30;

function run(args) {
  const reason = extractReason(args);
  const projectRoot = findProjectRoot();
  const timestamp = formatTimestamp(new Date());
  const safeReason = sanitizeSegment(reason);
  const snapshotId = `${timestamp}-${safeReason}`;
  const snapshotDir = path.join(projectRoot, "_dashboard-backups", snapshotId);

  console.log(`[backup-dashboard] 项目根: ${projectRoot}`);
  console.log(`[backup-dashboard] 快照: _dashboard-backups/${snapshotId}/`);

  fs.mkdirSync(snapshotDir, { recursive: true });

  const copied = [];
  for (const relativePath of TRACKED_FILES) {
    const source = path.join(projectRoot, relativePath);
    if (!fs.existsSync(source)) {
      console.log(`  [跳过] ${relativePath} (不存在)`);
      continue;
    }

    const target = path.join(snapshotDir, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    copied.push(relativePath);
    console.log(`  [已备份] ${relativePath}`);
  }

  const manifest = {
    snapshotId,
    createdAt: new Date().toISOString(),
    reason,
    projectRoot,
    files: copied
  };

  fs.writeFileSync(
    path.join(snapshotDir, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8"
  );

  // 写 latest 指针
  const latestPath = path.join(projectRoot, "_dashboard-backups", "latest.json");
  fs.writeFileSync(latestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  pruneOldSnapshots(projectRoot);

  console.log(`[backup-dashboard] 完成，共备份 ${copied.length} 个文件。`);
  return snapshotId;
}

/**
 * 从脚本所在位置向上找项目根（ai-dev-hq/）
 * 特征：存在 hub/ 和 dashboard/ 子目录
 */
function findProjectRoot() {
  // 从脚本所在位置向上找
  let dir = __dirname; // hub/runtime/
  for (let i = 0; i < 4; i++) {
    if (fs.existsSync(path.join(dir, "dashboard")) && fs.existsSync(path.join(dir, "hub"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break; // 到达根目录
    dir = parent;
  }
  // 回退：用 process.cwd()（即 ai-dev-hq/）
  return process.cwd();
}

function extractReason(args) {
  const idx = args.indexOf("--reason");
  if (idx !== -1 && args[idx + 1]) {
    return args[idx + 1];
  }
  return "manual";
}

function sanitizeSegment(value) {
  return String(value || "snapshot")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "snapshot";
}

function pruneOldSnapshots(projectRoot) {
  const backupRoot = path.join(projectRoot, "_dashboard-backups");
  if (!fs.existsSync(backupRoot)) return;

  const entries = fs.readdirSync(backupRoot, { withFileDirectories: true })
    .filter(name => name !== "latest.json")
    .map(name => ({ name, stat: fs.statSync(path.join(backupRoot, name)) }))
    .filter(e => e.stat.isDirectory())
    .sort((a, b) => a.stat.mtime - b.stat.mtime); // 从旧到新

  const stale = entries.slice(0, Math.max(0, entries.length - MAX_SNAPSHOTS));
  if (stale.length > 0) {
    console.log(`[backup-dashboard] 清理旧快照 ${stale.length} 个...`);
    for (const { name } of stale) {
      fs.rmSync(path.join(backupRoot, name), { recursive: true, force: true });
      console.log(`  [已删除] ${name}`);
    }
  }
}

function formatTimestamp(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  const s = String(date.getSeconds()).padStart(2, "0");
  return `${y}${m}${d}-${h}${min}${s}`;
}

// 直接运行时执行
if (require.main === module) {
  run(process.argv.slice(2));
}

module.exports = { run };
