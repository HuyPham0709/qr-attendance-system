import type { ScanHistoryEntry } from "../../models/types";

interface Props {
  scans: ScanHistoryEntry[];
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

function abbreviateName(fullName: string): string {
  const parts = fullName.split(" ");
  if (parts.length <= 2) return fullName;
  return parts[parts.length - 1] + " " + parts[parts.length - 2][0] + ".";
}

const RESULT_COLORS: Record<string, string> = {
  success: "#22c55e",
  offline_pending: "#f59e0b",
  duplicate: "#ef4444",
  invalid: "#ef4444",
  expired: "#f59e0b",
  wrong_geo: "#f59e0b",
  revoked: "#ef4444",
  system_error: "#ef4444",
};

const RESULT_LABELS: Record<string, string> = {
  success: "OK",
  offline_pending: "…",
  duplicate: "2×",
  invalid: "×",
  expired: "!",
  wrong_geo: "?",
  revoked: "—",
  system_error: "!",
};

export default function RecentScansStrip({ scans }: Props) {
  if (scans.length === 0) return null;

  return (
    <div className="w-full px-4">
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">
        {scans.map((scan, i) => (
          <div
            key={scan.id}
            className={[
              "shrink-0 flex items-center gap-2 bg-black/50 backdrop-blur-sm rounded-xl px-3 py-2 border border-white/10 transition-transform duration-200 hover:scale-105 hover:border-white/25",
              i === 0 ? "animate-card-in" : "",
            ].join(" ")}
          >
            <span
              className="text-xs font-black w-5 h-5 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: RESULT_COLORS[scan.result] + "33",
                color: RESULT_COLORS[scan.result],
              }}
            >
              {RESULT_LABELS[scan.result]}
            </span>
            <div>
              <div className="text-white text-xs font-semibold whitespace-nowrap">
                {abbreviateName(scan.attendeeName)}
              </div>
              <div className="text-slate-400 text-xs whitespace-nowrap font-mono tabular-nums">
                {formatTime(scan.timestamp)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
