import { readSchoolDb, writeSchoolDb } from "@/lib/db";
import { getTehranDateKey } from "@/lib/tehranTime";
import type { MuseHealthState } from "@/types/platform";

const globalForMuse = globalThis as typeof globalThis & {
  __schoolCrmMuseHealth?: MuseHealthState;
  __schoolCrmMuseLastPersistMs?: number;
};

function createEmptyHealth(todayKey: string): MuseHealthState {
  return {
    lastWakeAt: null,
    lastMethod: null,
    wakesToday: 0,
    repliesToday: 0,
    avgResponseSec: 0,
    todayKey,
  };
}

export async function getMuseHealthSnapshot(): Promise<MuseHealthState> {
  const todayKey = getTehranDateKey();
  if (globalForMuse.__schoolCrmMuseHealth) {
    if (globalForMuse.__schoolCrmMuseHealth.todayKey !== todayKey) {
      globalForMuse.__schoolCrmMuseHealth = {
        ...globalForMuse.__schoolCrmMuseHealth,
        wakesToday: 0,
        repliesToday: 0,
        avgResponseSec: 0,
        todayKey,
      };
    }
    return globalForMuse.__schoolCrmMuseHealth;
  }

  try {
    const db = await readSchoolDb();
    if (db.museHealth) {
      const state =
        db.museHealth.todayKey === todayKey
          ? db.museHealth
          : {
              ...db.museHealth,
              wakesToday: 0,
              repliesToday: 0,
              avgResponseSec: 0,
              todayKey,
            };
      globalForMuse.__schoolCrmMuseHealth = state;
      return state;
    }
  } catch {
    // ignore
  }

  const initial = createEmptyHealth(todayKey);
  globalForMuse.__schoolCrmMuseHealth = initial;
  return initial;
}

export async function recordMuseHeartbeat(opts: {
  method: string;
  replyLatencySec?: number;
  forcePersist?: boolean;
}): Promise<void> {
  const current = await getMuseHealthSnapshot();
  const nowIso = new Date().toISOString();
  const isWake = opts.method === "initialize" || opts.method === "tools/list";

  let nextReplies = current.repliesToday;
  let nextAvg = current.avgResponseSec;
  if (typeof opts.replyLatencySec === "number" && opts.replyLatencySec >= 0) {
    nextReplies = current.repliesToday + 1;
    nextAvg =
      current.repliesToday === 0
        ? Math.round(opts.replyLatencySec)
        : Math.round(
            (current.avgResponseSec * current.repliesToday + opts.replyLatencySec) /
              nextReplies
          );
  }

  const next: MuseHealthState = {
    lastWakeAt: nowIso,
    lastMethod: opts.method,
    wakesToday: isWake ? current.wakesToday + 1 : Math.max(1, current.wakesToday),
    repliesToday: nextReplies,
    avgResponseSec: nextAvg,
    todayKey: current.todayKey,
  };

  globalForMuse.__schoolCrmMuseHealth = next;

  const nowMs = Date.now();
  const lastPersist = globalForMuse.__schoolCrmMuseLastPersistMs ?? 0;
  if (opts.forcePersist || nowMs - lastPersist >= 60_000) {
    globalForMuse.__schoolCrmMuseLastPersistMs = nowMs;
    try {
      const db = await readSchoolDb();
      db.museHealth = next;
      await writeSchoolDb(db);
    } catch {
      // non-fatal
    }
  }
}
