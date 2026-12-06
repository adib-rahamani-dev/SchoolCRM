export function getClientHintPingMs(): number | undefined {
  if (typeof navigator === "undefined") return undefined;
  const nav = navigator as Navigator & {
    connection?: { rtt?: number };
  };
  const rtt = nav.connection?.rtt;
  if (typeof rtt === "number" && rtt > 0) {
    return Math.round(rtt);
  }
  return undefined;
}

export function getPingBadgeStyle(pingMs?: number): {
  label: string;
  className: string;
} | null {
  if (pingMs === undefined || pingMs === null) return null;
  if (pingMs <= 120) {
    return {
      label: `${pingMs}ms`,
      className: "bg-emerald-500/10 text-emerald-600",
    };
  }
  if (pingMs <= 280) {
    return {
      label: `${pingMs}ms`,
      className: "bg-amber-500/10 text-amber-600",
    };
  }
  return {
    label: `${pingMs}ms`,
    className: "bg-rose-500/10 text-rose-600",
  };
}
