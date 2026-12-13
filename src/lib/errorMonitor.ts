export interface SystemErrorEntry {
  id: string;
  timestamp: string;
  source: "api" | "auth" | "hamyar" | "mcp" | "system";
  statusCode?: number;
  message: string;
  path?: string;
}

const MAX_ERRORS = 50;

const globalForErrors = globalThis as typeof globalThis & {
  __schoolCrmErrorRing?: SystemErrorEntry[];
};

function getRing(): SystemErrorEntry[] {
  if (!globalForErrors.__schoolCrmErrorRing) {
    globalForErrors.__schoolCrmErrorRing = [];
  }
  return globalForErrors.__schoolCrmErrorRing;
}

export function recordSystemError(entry: {
  source: SystemErrorEntry["source"];
  statusCode?: number;
  message: string;
  path?: string;
}): void {
  const ring = getRing();
  ring.unshift({
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    source: entry.source,
    statusCode: entry.statusCode,
    message: entry.message.slice(0, 300),
    path: entry.path,
  });
  if (ring.length > MAX_ERRORS) {
    ring.length = MAX_ERRORS;
  }
}

export function getRecentSystemErrors(): SystemErrorEntry[] {
  return [...getRing()];
}
