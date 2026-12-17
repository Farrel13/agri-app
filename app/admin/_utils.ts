import { LogSeverity } from "@prisma/client";

/**
 * Format helper Waktu Indonesia Barat (WIB) untuk log & blacklist WAF.
 */
export function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return isoString;
  }
}

export function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / (24 * 3600));
  const hours = Math.floor((seconds % (24 * 3600)) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (days > 0) return `${days}h ${hours}j ${minutes}m`;
  if (hours > 0) return `${hours}j ${minutes}m ${secs}d`;
  return `${minutes}m ${secs}d`;
}

export function getSeverityBadge(severity: LogSeverity): string {
  switch (severity) {
    case "CRITICAL":
      return "bg-rose-100 text-rose-800 border-rose-300 font-bold";
    case "ALERT":
      return "bg-amber-100 text-amber-800 border-amber-300 font-bold";
    case "WARN":
      return "bg-yellow-100 text-yellow-800 border-yellow-300";
    case "INFO":
    default:
      return "bg-blue-50 text-blue-700 border-blue-200";
  }
}
