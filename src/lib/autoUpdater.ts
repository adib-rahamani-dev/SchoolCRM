import { exec, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { DATA_DIR as DB_DATA_DIR, DB_FILE } from "@/lib/db";

const execAsync = promisify(exec);

const WORKSPACE_ROOT = process.cwd();
const DATA_DIR = path.join(WORKSPACE_ROOT, ".data");
const STATE_FILE = path.join(DATA_DIR, "updater-state.json");

export interface CommitSummary {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
}

export interface DiagnosticCheck {
  id: string;
  name: string;
  status: "ok" | "warning" | "error" | "repaired";
  message: string;
  repairedAction?: string;
}

export interface DiagnosticReport {
  timestamp: string;
  overallStatus: "healthy" | "repaired" | "issues_found";
  repairedCount: number;
  errorCount: number;
  checks: DiagnosticCheck[];
}

export interface UpdateHistoryEntry {
  timestamp: string;
  fromCommit: string;
  toCommit: string;
  status: "success" | "failed" | "up_to_date";
  summary: string;
}

export interface UpdaterConfig {
  autoCheckEnabled: boolean;
  autoUpdateEnabled: boolean;
  autoRepairEnabled: boolean;
  checkIntervalMinutes: number;
  branch: string;
}

export interface UpdaterState {
  config: UpdaterConfig;
  lastCheckedAt: string | null;
  lastUpdatedAt: string | null;
  lastStatus: "idle" | "up_to_date" | "update_available" | "updating" | "error";
  lastError: string | null;
  localCommit: CommitSummary | null;
  remoteCommit: CommitSummary | null;
  behindCount: number;
  aheadCount: number;
  pendingCommits: CommitSummary[];
  repoUrl: string;
  lastDiagnostics: DiagnosticReport | null;
  history: UpdateHistoryEntry[];
}

const DEFAULT_CONFIG: UpdaterConfig = {
  autoCheckEnabled: true,
  autoUpdateEnabled: false,
  autoRepairEnabled: true,
  checkIntervalMinutes: 5,
  branch: "main",
};

const DEFAULT_STATE: UpdaterState = {
  config: DEFAULT_CONFIG,
  lastCheckedAt: null,
  lastUpdatedAt: null,
  lastStatus: "idle",
  lastError: null,
  localCommit: null,
  remoteCommit: null,
  behindCount: 0,
  aheadCount: 0,
  pendingCommits: [],
  repoUrl: "https://github.com/adib-rahamani-dev/SchoolCRM",
  lastDiagnostics: null,
  history: [],
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readUpdaterState(): UpdaterState {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) {
    return { ...DEFAULT_STATE, config: { ...DEFAULT_CONFIG } };
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<UpdaterState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      config: { ...DEFAULT_CONFIG, ...(parsed.config || {}) },
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : [],
    };
  } catch {
    return { ...DEFAULT_STATE, config: { ...DEFAULT_CONFIG } };
  }
}

export function writeUpdaterState(state: UpdaterState): void {
  ensureDataDir();
  const trimmed: UpdaterState = {
    ...state,
    history: state.history.slice(0, 20),
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(trimmed, null, 2), "utf-8");
}

async function runCmd(
  command: string,
  timeoutMs = 60_000
): Promise<{ stdout: string; stderr: string }> {
  return execAsync(command, {
    cwd: WORKSPACE_ROOT,
    timeout: timeoutMs,
    maxBuffer: 1024 * 1024 * 4,
  });
}

async function getCommitInfo(ref: string): Promise<CommitSummary | null> {
  try {
    const { stdout } = await runCmd(
      `git log -1 --format="%H|%h|%s|%an|%cI" ${ref}`
    );
    const line = stdout.trim();
    if (!line) return null;
    const [hash, shortHash, message, author, date] = line.split("|");
    return { hash, shortHash, message, author, date };
  } catch {
    return null;
  }
}

async function getRepoUrl(): Promise<string> {
  try {
    const { stdout } = await runCmd("git remote get-url origin");
    return stdout.trim().replace(/\.git$/, "");
  } catch {
    return DEFAULT_STATE.repoUrl;
  }
}

export async function checkGitHubUpdates(): Promise<UpdaterState> {
  const state = readUpdaterState();
  const branch = state.config.branch || "main";
  state.repoUrl = await getRepoUrl();
  state.lastCheckedAt = new Date().toISOString();
  state.lastError = null;

  try {
    await runCmd(`git fetch origin ${branch} --prune`, 30_000);

    const localCommit = await getCommitInfo("HEAD");
    const remoteCommit = await getCommitInfo(`origin/${branch}`);
    state.localCommit = localCommit;
    state.remoteCommit = remoteCommit;

    const { stdout: countsOut } = await runCmd(
      `git rev-list --left-right --count HEAD...origin/${branch}`
    );
    const [aheadStr, behindStr] = countsOut.trim().split(/\s+/);
    state.aheadCount = Number.parseInt(aheadStr || "0", 10) || 0;
    state.behindCount = Number.parseInt(behindStr || "0", 10) || 0;

    if (state.behindCount > 0) {
      const { stdout: logOut } = await runCmd(
        `git log HEAD..origin/${branch} -n 10 --format="%H|%h|%s|%an|%cI"`
      );
      state.pendingCommits = logOut
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [hash, shortHash, message, author, date] = line.split("|");
          return { hash, shortHash, message, author, date };
        });
      state.lastStatus = "update_available";
    } else {
      state.pendingCommits = [];
      state.lastStatus = "up_to_date";
    }
  } catch (err) {
    state.lastStatus = "error";
    state.lastError =
      err instanceof Error ? err.message : "خطا در بررسی مخزن گیت‌هاب";
  }

  writeUpdaterState(state);
  return state;
}

export async function runDiagnosticsAndRepair(
  autoRepair = true
): Promise<DiagnosticReport> {
  const checks: DiagnosticCheck[] = [];
  let repairedCount = 0;
  let errorCount = 0;

  // 1. Data directory check
  try {
    ensureDataDir();
    checks.push({
      id: "data_dir",
      name: "پوشه داده‌های سیستم (.data)",
      status: "ok",
      message: "پوشه داده‌ها در دسترس و قابل نوشتن است.",
    });
  } catch (err) {
    errorCount++;
    checks.push({
      id: "data_dir",
      name: "پوشه داده‌های سیستم (.data)",
      status: "error",
      message: err instanceof Error ? err.message : "خطا در دسترسی به پوشه .data",
    });
  }

  // 2. Git working tree & merge conflict check
  try {
    const { stdout: statusOut } = await runCmd("git status --porcelain");
    const lines = statusOut.trim().split(/\r?\n/).filter(Boolean);
    const hasConflicts = lines.some((l) => /^(UU|AA|DD|AU|UA|DU|UD)\s/.test(l));

    if (hasConflicts) {
      if (autoRepair) {
        await runCmd("git merge --abort").catch(() => undefined);
        repairedCount++;
        checks.push({
          id: "git_status",
          name: "وضعیت مخزن Git",
          status: "repaired",
          message: "تعارض (Merge Conflict) شناسایی و به صورت خودکار برطرف شد.",
          repairedAction: "git merge --abort",
        });
      } else {
        errorCount++;
        checks.push({
          id: "git_status",
          name: "وضعیت مخزن Git",
          status: "error",
          message: "تعارض (Merge Conflict) در فایل‌های مخزن وجود دارد.",
        });
      }
    } else if (lines.length > 0) {
      checks.push({
        id: "git_status",
        name: "وضعیت مخزن Git",
        status: "warning",
        message: `${lines.length} تغییر محلی ثبت‌نشده وجود دارد (هنگام آپدیت به صورت خودکار Stash می‌شود).`,
      });
    } else {
      checks.push({
        id: "git_status",
        name: "وضعیت مخزن Git",
        status: "ok",
        message: "مخزن Git تمیز و آماده به‌روزرسانی است.",
      });
    }
  } catch (err) {
    errorCount++;
    checks.push({
      id: "git_status",
      name: "وضعیت مخزن Git",
      status: "error",
      message: err instanceof Error ? err.message : "خطا در بررسی وضعیت Git",
    });
  }

  // 3. Node dependencies check
  try {
    const nodeModulesPath = path.join(WORKSPACE_ROOT, "node_modules");
    const pkgLockPath = path.join(WORKSPACE_ROOT, "package-lock.json");
    const hiddenLockPath = path.join(nodeModulesPath, ".package-lock.json");

    const needsInstall =
      !fs.existsSync(nodeModulesPath) ||
      (fs.existsSync(pkgLockPath) &&
        (!fs.existsSync(hiddenLockPath) ||
          fs.statSync(pkgLockPath).mtimeMs > fs.statSync(hiddenLockPath).mtimeMs));

    if (needsInstall) {
      if (autoRepair) {
        await runCmd("npm install --no-audit --no-fund", 120_000);
        repairedCount++;
        checks.push({
          id: "dependencies",
          name: "وابستگی‌های Node.js",
          status: "repaired",
          message: "وابستگی‌های ناقص یا قدیمی با موفقیت نصب و همگام‌سازی شدند.",
          repairedAction: "npm install",
        });
      } else {
        errorCount++;
        checks.push({
          id: "dependencies",
          name: "وابستگی‌های Node.js",
          status: "error",
          message: "وابستگی‌های node_modules نیاز به نصب یا همگام‌سازی دارند.",
        });
      }
    } else {
      checks.push({
        id: "dependencies",
        name: "وابستگی‌های Node.js",
        status: "ok",
        message: "تمامی پکیج‌ها و وابستگی‌ها به‌روز و سالم هستند.",
      });
    }
  } catch (err) {
    errorCount++;
    checks.push({
      id: "dependencies",
      name: "وابستگی‌های Node.js",
      status: "error",
      message: err instanceof Error ? err.message : "خطا در بررسی وابستگی‌ها",
    });
  }

  // 4. TypeScript type-check
  try {
    await runCmd("npx tsc --noEmit", 90_000);
    checks.push({
      id: "typescript",
      name: "بررسی تایپ‌ها و ساختار کد (TypeScript)",
      status: "ok",
      message: "هیچ خطای تایپی در سورس کد یافت نشد.",
    });
  } catch (err) {
    errorCount++;
    const detail = err instanceof Error ? err.message.slice(0, 220) : "خطای TypeScript";
    checks.push({
      id: "typescript",
      name: "بررسی تایپ‌ها و ساختار کد (TypeScript)",
      status: "error",
      message: `خطای کامپایل TypeScript شناسایی شد: ${detail}`,
    });
  }

  const report: DiagnosticReport = {
    timestamp: new Date().toISOString(),
    overallStatus:
      errorCount > 0 ? "issues_found" : repairedCount > 0 ? "repaired" : "healthy",
    repairedCount,
    errorCount,
    checks,
  };

  const state = readUpdaterState();
  state.lastDiagnostics = report;
  writeUpdaterState(state);

  return report;
}

export async function performUpdate(): Promise<{
  state: UpdaterState;
  diagnostics: DiagnosticReport;
  updated: boolean;
}> {
  let state = await checkGitHubUpdates();
  const branch = state.config.branch || "main";
  const fromCommit = state.localCommit?.shortHash || "unknown";

  if (state.behindCount === 0) {
    const diagnostics = await runDiagnosticsAndRepair(state.config.autoRepairEnabled);
    state = readUpdaterState();
    return { state, diagnostics, updated: false };
  }

  state.lastStatus = "updating";
  state.lastError = null;
  writeUpdaterState(state);

  let stashed = false;
  try {
    const { stdout: statusOut } = await runCmd("git status --porcelain");
    if (statusOut.trim().length > 0) {
      await runCmd(
        `git stash push -u -m "auto-updater-${Date.now()}"`,
        30_000
      );
      stashed = true;
    }

    const { stdout: changedFiles } = await runCmd(
      `git diff --name-only HEAD origin/${branch}`
    );
    const pkgChanged =
      changedFiles.includes("package.json") ||
      changedFiles.includes("package-lock.json");

    await runCmd(`git pull --ff-only origin ${branch}`, 60_000);

    if (pkgChanged) {
      await runCmd("npm install --no-audit --no-fund", 120_000);
    }

    if (stashed) {
      await runCmd("git stash pop").catch(() => undefined);
    }

    const diagnostics = await runDiagnosticsAndRepair(state.config.autoRepairEnabled);
    state = await checkGitHubUpdates();
    const toCommit = state.localCommit?.shortHash || "unknown";

    state.lastUpdatedAt = new Date().toISOString();
    state.history.unshift({
      timestamp: state.lastUpdatedAt,
      fromCommit,
      toCommit,
      status: "success",
      summary: `به‌روزرسانی موفق از ${fromCommit} به ${toCommit}`,
    });
    writeUpdaterState(state);

    return { state, diagnostics, updated: true };
  } catch (err) {
    if (stashed) {
      await runCmd("git stash pop").catch(() => undefined);
    }
    const message =
      err instanceof Error ? err.message : "خطا در اعمال به‌روزرسانی";
    state.lastStatus = "error";
    state.lastError = message;
    state.history.unshift({
      timestamp: new Date().toISOString(),
      fromCommit,
      toCommit: fromCommit,
      status: "failed",
      summary: message,
    });
    writeUpdaterState(state);

    const diagnostics = await runDiagnosticsAndRepair(state.config.autoRepairEnabled);
    return { state: readUpdaterState(), diagnostics, updated: false };
  }
}

export function updateUpdaterConfig(
  partial: Partial<UpdaterConfig>
): UpdaterState {
  const state = readUpdaterState();
  state.config = {
    ...state.config,
    ...partial,
    checkIntervalMinutes: Math.max(
      5,
      Math.min(1440, partial.checkIntervalMinutes ?? state.config.checkIntervalMinutes)
    ),
  };
  writeUpdaterState(state);
  ensureAutoUpdateScheduler();
  return state;
}

const globalForUpdater = globalThis as typeof globalThis & {
  __schoolCrmAutoUpdaterTimer?: ReturnType<typeof setInterval>;
};

export function ensureAutoUpdateScheduler(): void {
  if (globalForUpdater.__schoolCrmAutoUpdaterTimer) {
    clearInterval(globalForUpdater.__schoolCrmAutoUpdaterTimer);
    globalForUpdater.__schoolCrmAutoUpdaterTimer = undefined;
  }

  const state = readUpdaterState();
  if (!state.config.autoCheckEnabled) return;

  const intervalMs = state.config.checkIntervalMinutes * 60 * 1000;
  globalForUpdater.__schoolCrmAutoUpdaterTimer = setInterval(async () => {
    try {
      const current = readUpdaterState();
      if (!current.config.autoCheckEnabled) return;
      const checked = await checkGitHubUpdates();
      if (checked.behindCount > 0 && checked.config.autoUpdateEnabled) {
        await performUpdate();
      } else if (checked.config.autoRepairEnabled) {
        await runDiagnosticsAndRepair(true);
      }
    } catch {
      // Background check errors are recorded in state
    }
  }, intervalMs);

  if (typeof globalForUpdater.__schoolCrmAutoUpdaterTimer.unref === "function") {
    globalForUpdater.__schoolCrmAutoUpdaterTimer.unref();
  }
}

export interface ServerTelemetry {
  nodeRssMb: number;
  nodeHeapMb: number;
  ramLimitMb: number;
  uptimeSec: number;
  dbSizeKb: number;
  lastBackupAt: string | null;
  lockActive: boolean;
  rollbackDetected: boolean;
  autoupdateLogLines: string[];
  watchdogLogLines: string[];
}

function resolveRuntimeFile(parts: string[]): string {
  const rootDir = process.env.SCHOOL_ROOT_DIR || process.cwd();
  return path.resolve(/*turbopackIgnore: true*/ rootDir, parts.join(""));
}

function readTailLines(candidates: string[], maxLines = 30): string[] {
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
        const content = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf8");
        const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
        return lines.slice(-maxLines);
      }
    } catch {
      // ignore unreadable log
    }
  }
  return [];
}

export async function checkGitHubUpdatesThrottled(force = false): Promise<UpdaterState> {
  const state = readUpdaterState();
  const lastMs = state.lastCheckedAt ? new Date(state.lastCheckedAt).getTime() : 0;
  if (!force && Date.now() - lastMs < 120_000 && state.localCommit) {
    return state;
  }
  return checkGitHubUpdates();
}

export function getServerTelemetry(): ServerTelemetry {
  const mem = process.memoryUsage();
  const nodeRssMb = Math.round(mem.rss / 1024 / 1024);
  const nodeHeapMb = Math.round(mem.heapUsed / 1024 / 1024);

  let dbSizeKb = 0;
  try {
    if (fs.existsSync(DB_FILE)) {
      dbSizeKb = Math.round(fs.statSync(DB_FILE).size / 1024);
    }
  } catch {
    // ignore
  }

  let lastBackupAt: string | null = null;
  try {
    const backupDir = path.join(DB_DATA_DIR, "backups");
    if (fs.existsSync(backupDir)) {
      const files = fs
        .readdirSync(backupDir)
        .filter((f) => f.startsWith("school-db.backup.") && f.endsWith(".json"))
        .map((f) => ({
          name: f,
          mtimeMs: fs.statSync(path.join(backupDir, f)).mtimeMs,
        }))
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      if (files[0]) {
        lastBackupAt = new Date(files[0].mtimeMs).toISOString();
      }
    }
  } catch {
    // ignore
  }

  let lockActive = false;
  try {
    lockActive =
      fs.existsSync(/*turbopackIgnore: true*/ resolveRuntimeFile([".autoupdate", ".lock"])) ||
      fs.existsSync(/*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ WORKSPACE_ROOT, ".autoupdate.lock"));
  } catch {
    lockActive = false;
  }

  const autoupdateLogLines = readTailLines(
    [
      resolveRuntimeFile(["autoupdate", ".log"]),
      path.resolve(/*turbopackIgnore: true*/ WORKSPACE_ROOT, "autoupdate.log"),
    ],
    40
  );
  const watchdogLogLines = readTailLines(
    [
      resolveRuntimeFile(["watchdog", ".log"]),
      path.resolve(/*turbopackIgnore: true*/ WORKSPACE_ROOT, "watchdog.log"),
    ],
    40
  );

  const rollbackDetected = autoupdateLogLines.some(
    (l) => /rollback|رول‌بک|reverted/i.test(l)
  );

  return {
    nodeRssMb,
    nodeHeapMb,
    ramLimitMb: 512,
    uptimeSec: Math.round(process.uptime()),
    dbSizeKb,
    lastBackupAt,
    lockActive,
    rollbackDetected,
    autoupdateLogLines,
    watchdogLogLines,
  };
}

export function triggerDetachedScheduledUpdate(): { started: boolean; method: string } {
  try {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-WindowStyle", "Hidden", "-Command", "Start-ScheduledTask -TaskName 'SchoolCRM_AutoUpdate'"],
      { detached: true, stdio: "ignore" }
    );
    child.unref();
    return { started: true, method: "SchoolCRM_AutoUpdate" };
  } catch {
    return { started: false, method: "fallback" };
  }
}

export interface VersionControlOverview {
  branch: string;
  head: CommitSummary | null;
  originMainHash: string | null;
  behindCount: number;
  commits: CommitSummary[];
  hasNextPrevRollback: boolean;
  lastDeployStatus: "SUCCESS" | "FAILED" | "ROLLBACK";
  cachedAt: string;
}

const globalForVc = globalThis as typeof globalThis & {
  __schoolCrmVcCache?: { data: VersionControlOverview; fetchedAt: number };
};

export async function getVersionControlOverview(
  force = false
): Promise<VersionControlOverview> {
  const now = Date.now();
  if (
    !force &&
    globalForVc.__schoolCrmVcCache &&
    now - globalForVc.__schoolCrmVcCache.fetchedAt < 60_000
  ) {
    return globalForVc.__schoolCrmVcCache.data;
  }

  const state = readUpdaterState();
  const branch = state.config.branch || "main";
  let currentBranch = branch;
  try {
    const { stdout } = await runCmd("git rev-parse --abbrev-ref HEAD", 5000);
    if (stdout.trim()) currentBranch = stdout.trim();
  } catch {
    // keep default
  }

  const head = await getCommitInfo("HEAD");
  const originCommit = await getCommitInfo(`origin/${branch}`);

  let behindCount = state.behindCount;
  try {
    const { stdout } = await runCmd(
      `git rev-list --count HEAD..origin/${branch}`,
      5000
    );
    const parsed = Number.parseInt(stdout.trim(), 10);
    if (!Number.isNaN(parsed)) behindCount = parsed;
  } catch {
    // keep state.behindCount
  }

  let commits: CommitSummary[] = [];
  try {
    const { stdout } = await runCmd(
      `git log -n 15 --pretty=format:"%H|%h|%s|%an|%cI"`,
      8000
    );
    commits = stdout
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [hash, shortHash, message, author, date] = line.split("|");
        return { hash, shortHash, message, author, date };
      });
  } catch {
    commits = [];
  }

  let hasNextPrevRollback = false;
  try {
    hasNextPrevRollback =
      fs.existsSync(/*turbopackIgnore: true*/ resolveRuntimeFile([".next_prev"])) ||
      fs.existsSync(
        /*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ WORKSPACE_ROOT, ".next_prev")
      );
  } catch {
    hasNextPrevRollback = false;
  }

  const telemetry = getServerTelemetry();
  const lastDeployStatus: VersionControlOverview["lastDeployStatus"] =
    telemetry.rollbackDetected
      ? "ROLLBACK"
      : state.lastStatus === "error"
      ? "FAILED"
      : "SUCCESS";

  const overview: VersionControlOverview = {
    branch: currentBranch,
    head,
    originMainHash: originCommit?.shortHash ?? null,
    behindCount,
    commits,
    hasNextPrevRollback,
    lastDeployStatus,
    cachedAt: new Date().toISOString(),
  };

  globalForVc.__schoolCrmVcCache = { data: overview, fetchedAt: now };
  return overview;
}

export function triggerRollbackTask(): { started: boolean; message: string } {
  try {
    const nextPrevRuntime = resolveRuntimeFile([".next_prev"]);
    const nextPrevLocal = path.resolve(
      /*turbopackIgnore: true*/ WORKSPACE_ROOT,
      ".next_prev"
    );
    const exists =
      fs.existsSync(/*turbopackIgnore: true*/ nextPrevRuntime) ||
      fs.existsSync(/*turbopackIgnore: true*/ nextPrevLocal);

    if (!exists) {
      return { started: false, message: "اسنپ‌شات .next_prev برای بازگشت یافت نشد." };
    }

    const triggerFile = resolveRuntimeFile([".rollback.trigger"]);
    fs.writeFileSync(/*turbopackIgnore: true*/ triggerFile, new Date().toISOString(), "utf8");

    const psScript = `
      $root = if ($env:SCHOOL_ROOT_DIR) { $env:SCHOOL_ROOT_DIR } else { '${WORKSPACE_ROOT.replace(/'/g, "''")}' }
      $prev = Join-Path $root '.next_prev'
      $curr = Join-Path $root '.next'
      if (Test-Path $prev) {
        if (Test-Path $curr) { Remove-Item -Recurse -Force $curr -ErrorAction SilentlyContinue }
        Rename-Item -Path $prev -NewName '.next' -Force
        Start-ScheduledTask -TaskName 'SchoolCRM_AutoUpdate' -ErrorAction SilentlyContinue
      }
    `.trim();

    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psScript],
      { detached: true, stdio: "ignore" }
    );
    child.unref();
    return {
      started: true,
      message: "فرآیند بازگشت به نسخه قبلی (.next_prev) در پس‌زمینه آغاز شد.",
    };
  } catch {
    return { started: false, message: "خطا در اجرای فرآیند بازگشت به نسخه قبلی." };
  }
}
