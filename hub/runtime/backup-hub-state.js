const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const trackedFiles = [
  "tasks.json",
  "approvals.json",
  "audit-log.json",
  "audit-log.js",
  "state.js",
  "mailbox.json"
];

function backupHubState(options = {}) {
  const hubDir = resolveHubDir(options.hubRoot);
  const config = resolveBackupConfig(hubDir);

  if (!config.enabled) {
    return { enabled: false };
  }

  const timestamp = formatTimestamp(new Date());
  const reason = sanitizeSegment(options.reason || "state-change");
  const snapshotId = `${timestamp}-${reason}`;
  const snapshotDir = path.join(config.localDir, snapshotId);
  const copiedFiles = [];

  fs.mkdirSync(snapshotDir, { recursive: true });

  for (const fileName of trackedFiles) {
    const sourcePath = path.join(hubDir, fileName);
    if (!fs.existsSync(sourcePath)) {
      continue;
    }

    const targetPath = path.join(snapshotDir, fileName);
    fs.copyFileSync(sourcePath, targetPath);
    copiedFiles.push(fileName);
  }

  const manifest = {
    snapshotId,
    createdAt: new Date().toISOString(),
    reason: options.reason || "state-change",
    sourceHubDir: hubDir,
    files: copiedFiles
  };

  fs.writeFileSync(
    path.join(snapshotDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(config.localDir, "latest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );

  pruneSnapshots(config.localDir, config.retentionCount);

  if (config.remote.enabled) {
    syncSnapshotToRemote(snapshotDir, snapshotId, config.remote);
  }

  return {
    enabled: true,
    snapshotId,
    snapshotDir,
    remoteEnabled: config.remote.enabled
  };
}

function resolveHubDir(inputRoot) {
  const candidate = path.resolve(inputRoot || path.join(__dirname, ".."));
  if (fs.existsSync(path.join(candidate, "tasks.json"))) {
    return candidate;
  }
  return path.join(candidate, "hub");
}

function resolveBackupConfig(hubDir) {
  const localDir = path.resolve(
    process.env.HQ_BACKUP_DIR || path.join(hubDir, "_backups")
  );
  const remoteHost = process.env.HQ_BACKUP_REMOTE_HOST || "";
  const remoteUser = process.env.HQ_BACKUP_REMOTE_USER || "";
  const remoteDir = process.env.HQ_BACKUP_REMOTE_DIR || "/opt/addh-backups/hub";
  const remotePort = process.env.HQ_BACKUP_REMOTE_PORT || "22";
  const sshKey = process.env.HQ_BACKUP_SSH_KEY || "";
  const enabled = normalizeBoolean(process.env.HQ_BACKUP_ENABLED, true);

  return {
    enabled,
    localDir,
    retentionCount: normalizePositiveInt(process.env.HQ_BACKUP_RETENTION, 120),
    remote: {
      enabled: Boolean(remoteHost && remoteUser),
      host: remoteHost,
      user: remoteUser,
      dir: remoteDir,
      port: remotePort,
      sshKey,
      timeoutMs: normalizePositiveInt(process.env.HQ_BACKUP_SYNC_TIMEOUT_MS, 15000)
    }
  };
}

function syncSnapshotToRemote(snapshotDir, snapshotId, remote) {
  const destination = `${remote.user}@${remote.host}:${remote.dir}/${snapshotId}`;
  const sshArgs = buildSshArgs(remote);
  const mkdirResult = spawnSync(
    "ssh",
    [...sshArgs, `${remote.user}@${remote.host}`, `mkdir -p '${remote.dir}/${snapshotId}'`],
    { encoding: "utf8", timeout: remote.timeoutMs }
  );

  if (mkdirResult.error) {
    throw new Error(`Remote backup mkdir failed: ${mkdirResult.error.message}`);
  }
  if (mkdirResult.status !== 0) {
    throw new Error(`Remote backup mkdir failed: ${stderrOrStdout(mkdirResult)}`);
  }

  const scpArgs = buildScpArgs(remote);
  for (const fileName of fs.readdirSync(snapshotDir)) {
    const localPath = path.join(snapshotDir, fileName);
    const copyResult = spawnSync(
      "scp",
      [...scpArgs, localPath, `${destination}/${fileName}`],
      { encoding: "utf8", timeout: remote.timeoutMs }
    );

    if (copyResult.error) {
      throw new Error(`Remote backup copy failed: ${copyResult.error.message}`);
    }
    if (copyResult.status !== 0) {
      throw new Error(`Remote backup copy failed: ${stderrOrStdout(copyResult)}`);
    }
  }
}

function buildSshArgs(remote) {
  const args = [
    "-o", "StrictHostKeyChecking=no",
    "-o", "BatchMode=yes",
    "-o", "ConnectTimeout=10",
    "-p", String(remote.port)
  ];
  if (remote.sshKey) {
    args.unshift(remote.sshKey);
    args.unshift("-i");
  }
  return args;
}

function buildScpArgs(remote) {
  const args = [
    "-o", "StrictHostKeyChecking=no",
    "-o", "BatchMode=yes",
    "-o", "ConnectTimeout=10",
    "-P", String(remote.port)
  ];
  if (remote.sshKey) {
    args.unshift(remote.sshKey);
    args.unshift("-i");
  }
  return args;
}

function pruneSnapshots(localDir, retentionCount) {
  const entries = fs.readdirSync(localDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((left, right) => left.name.localeCompare(right.name));

  const staleEntries = entries.slice(0, Math.max(0, entries.length - retentionCount));
  for (const entry of staleEntries) {
    fs.rmSync(path.join(localDir, entry.name), { recursive: true, force: true });
  }
}

function normalizeBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function normalizePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function sanitizeSegment(value) {
  return String(value || "snapshot")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "snapshot";
}

function formatTimestamp(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}-${hour}${minute}${second}`;
}

function stderrOrStdout(result) {
  return String(result.stderr || result.stdout || "unknown backup failure").trim();
}

module.exports = {
  backupHubState
};
