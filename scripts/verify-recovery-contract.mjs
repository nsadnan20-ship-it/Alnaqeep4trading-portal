import { readFile } from "node:fs/promises";

const requiredFiles = [
  ".github/workflows/recovery-drill.yml",
  "scripts/backup-database.sh",
  "scripts/restore-drill.sh",
  "docs/recovery-runbook.md",
];

for (const file of requiredFiles) {
  await readFile(file, "utf8").catch(() => {
    throw new Error(`Recovery contract missing required file: ${file}`);
  });
}

const backup = await readFile("scripts/backup-database.sh", "utf8");
const restore = await readFile("scripts/restore-drill.sh", "utf8");
const workflow = await readFile(".github/workflows/recovery-drill.yml", "utf8");

const assertions = [
  [backup.includes("pg_dump"), "backup script must use pg_dump"],
  [backup.includes("sha256sum"), "backup script must checksum the dump"],
  [restore.includes("pg_restore"), "restore drill must use pg_restore"],
  [restore.includes("RESTORE_DRILL_ACK"), "restore drill must require explicit acknowledgement"],
  [restore.includes("SOURCE_DATABASE_URL"), "restore drill must know the source database"],
  [restore.includes("RESTORE_DATABASE_URL"), "restore drill must require a separate restore database"],
  [workflow.includes("workflow_dispatch"), "recovery workflow must be manual until secrets are provisioned"],
  [workflow.includes("RECOVERY_SOURCE_DATABASE_URL"), "workflow must use the dedicated source secret"],
  [workflow.includes("RECOVERY_RESTORE_DATABASE_URL"), "workflow must use the dedicated restore secret"],
];

for (const [ok, message] of assertions) {
  if (!ok) throw new Error(`Recovery contract violation: ${message}`);
}

console.log("Recovery contract verified: backup, checksum, isolated restore drill, and explicit acknowledgement are present.");
