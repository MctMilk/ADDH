const path = require("path");
const { backupHubState } = require("./backup-hub-state");

const args = process.argv.slice(2);
const reasonIndex = args.indexOf("--reason");
const hubRootIndex = args.indexOf("--hub-root");

const reason = reasonIndex >= 0 ? args[reasonIndex + 1] : "manual";
const hubRoot = hubRootIndex >= 0 ? args[hubRootIndex + 1] : path.join(__dirname, "..");

const result = backupHubState({
  hubRoot,
  reason
});

process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
