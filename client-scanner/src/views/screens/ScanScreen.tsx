import React, { useCallback, useEffect, useRef } from "react";
import {
  CheckCircle,
  XCircle,
  WarningOctagon,
  Clock,
  Warning,
  QrCode,
  ArrowsClockwise,
  UserCheck,
} from "@phosphor-icons/react";
import type { Event, Gate, ScanResult, ScanHistoryEntry } from "../../models/types";
import type { ScannerState, ScannerActions } from "../../controllers/useScanner";
import type { SyncQueueState, SyncQueueActions } from "../../controllers/useSyncQueue";
import { useQrCamera } from "../../controllers/useQrCamera";
import OfflineBanner from "../components/OfflineBanner";
import RecentScansStrip from "../components/RecentScansStrip";

interface Props {
  event: Event;
  gate: Gate;
  scannerState: ScannerState;
  scannerActions: ScannerActions;
  syncState: SyncQueueState;
  syncActions: SyncQueueActions;
  manualActions: {
    openModal: () => void;
  };
  onSwitchGate: () => void;
  onOpenSyncDetail: () => void;
}

function formatClock(timestampStr: string): string {
  try {
    const d = new Date(timestampStr);
    return new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return "";
  }
}

function CameraPreview({ stream }: { stream: MediaStream | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  if (!stream) return null;
  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className="absolute inset-0 w-full h-full object-cover"
    />
  );
}

function CameraNotice({
  status,
  message,
  onRetry,
}: {
  status: string;
  message: string | null;
  onRetry: () => void;
}) {
  if (status === "active" || status === "idle") return null;
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 bg-[#14211D]/90 text-center">
      <p className="text-xs font-mono text-[#FF5A36] uppercase tracking-wider mb-2 font-bold">
        {status === "error" ? "Lỗi camera" : "Đang kết nối camera"}
      </p>
      <p className="text-sm text-[#E2DDD0] max-w-xs mb-4">
        {message || "Không thể truy cập camera thiết bị. Vui lòng cấp quyền hoặc thử lại."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="px-4 py-2 bg-[#FF5A36] text-[#FFFDF7] text-xs font-mono font-bold rounded-lg uppercase tracking-wider active:scale-95"
      >
        Thử lại kết nối
      </button>
    </div>
  );
}

/** Khung ngắm QR — Venue Signal Gate Instrument */
function Viewfinder({ size, isIdle }: { size: number; isIdle: boolean }) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      {[
        "top-0 left-0 border-t-4 border-l-4 rounded-tl-xl",
        "top-0 right-0 border-t-4 border-r-4 rounded-tr-xl",
        "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-xl",
        "bottom-0 right-0 border-b-4 border-r-4 rounded-br-xl",
      ].map((cls, i) => (
        <div key={i} className={`absolute w-10 h-10 ${cls} border-[#FF5A36]`} />
      ))}

      <div className="absolute inset-2 bg-black/25 rounded-lg border border-[#2D4D41]/30" />

      {isIdle && (
        <div
          className="absolute left-3 right-3 h-0.5 rounded-full animate-scan-line"
          style={{
            background: "linear-gradient(to right, transparent, #FF5A36, #C7F36B, #FF5A36, transparent)",
            boxShadow: "0 0 10px #FF5A36",
          }}
        />
      )}

      {isIdle && (
        <div className="absolute inset-0 flex items-end justify-center pb-4">
          <span className="text-[#C7F36B] font-mono text-[11px] font-bold tracking-widest uppercase bg-[#14211D]/80 px-2.5 py-0.5 rounded border border-[#2D4D41]">
            ĐƯA QR VÀO KHUNG
          </span>
        </div>
      )}
    </div>
  );
}

function renderStatusIcon(result: string) {
  switch (result) {
    case "server_confirmed":
    case "success":
      return <CheckCircle size={16} weight="fill" className="text-[#16A34A]" />;
    case "offline_pending":
      return <Clock size={16} weight="fill" className="text-[#F59E0B]" />;
    case "duplicate":
      return <WarningOctagon size={16} weight="fill" className="text-[#FF5A36]" />;
    case "invalid":
      return <XCircle size={16} weight="fill" className="text-[#EF4444]" />;
    case "system_error":
    default:
      return <Warning size={16} weight="fill" className="text-[#EF4444]" />;
  }
}

function ActivityRow({ scan, index }: { scan: ScanHistoryEntry; index: number }) {
  return (
    <div
      style={{ "--i": index } as React.CSSProperties}
      className="animate-card-in group flex items-center gap-3 py-2 px-2.5 rounded-lg transition-colors duration-150 hover:bg-[#192C25]"
    >
      <div className="w-7 h-7 rounded-lg bg-[#14211D] border border-[#2D4D41] flex items-center justify-center shrink-0">
        {renderStatusIcon(scan.result)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[#FFFDF7] text-xs font-bold truncate">{scan.attendeeName}</div>
        <div className="text-[#6B8A7D] text-[10px] font-mono">{scan.ticketTypeName || "Vé tiêu chuẩn"}</div>
      </div>
      <div className="text-[#8EA399] text-[11px] font-mono tabular-nums shrink-0">
        {formatClock(scan.timestamp)}
      </div>
    </div>
  );
}

export default function ScanScreen({
  event,
  gate,
  scannerState,
  scannerActions,
  syncState,
  syncActions,
  manualActions,
  onSwitchGate,
  onOpenSyncDetail,
}: Props) {
  const handleScan = useCallback(async (token: string) => {
    await scannerActions.simulateScan(token, gate.code, event.id);
    syncActions.refreshQueue();
  }, [event.id, gate.code, scannerActions, syncActions]);

  const checkedIn = event.stats.totalCheckedIn;
  const total = event.stats.totalRegistered;
  const pct = total > 0 ? Math.round((checkedIn / total) * 100) : 0;
  const isIdle = scannerState.scanState === "idle";
  const camera = useQrCamera(handleScan, isIdle);

  return (
    <>
      {/* ============================== MOBILE (< lg) ============================== */}
      <div className="lg:hidden relative w-full h-dvh overflow-hidden bg-[#0A100E]">
        <div className="absolute inset-0 bg-[#0A100E]" />
        <CameraPreview stream={camera.stream} />
        <div className="absolute inset-0 camera-noise opacity-20" />
        <CameraNotice status={camera.status} message={camera.message} onRetry={camera.start} />

        {/* Offline / sync banner */}
        <div className="absolute top-0 inset-x-0 z-20">
          <OfflineBanner
            isOnline={syncState.isOnline}
            pendingCount={syncState.pendingCount}
            isSyncing={syncState.isSyncing}
            syncedCount={syncState.syncedCount}
            totalQueued={syncState.totalQueued}
            syncComplete={syncState.syncComplete}
            syncError={syncState.syncError}
            onTapBanner={onOpenSyncDetail}
            onDismiss={syncActions.dismissSyncBanner}
          />
        </div>

        {/* Top overlay */}
        <div className="absolute top-0 inset-x-0 z-10 pt-safe">
          <div
            className="flex items-center justify-between px-4 py-3 bg-gradient-to-b from-[#14211D]/90 to-transparent"
            style={{
              paddingTop:
                syncState.isOnline && !syncState.isSyncing && !syncState.syncComplete && !syncState.syncError && syncState.pendingCount === 0
                  ? "12px"
                  : "48px",
            }}
          >
            <div className="min-w-0">
              <span className="text-[#C7F36B] font-mono text-[10px] uppercase tracking-wider font-bold">
                {gate.name}
              </span>
              <h2 className="text-[#FFFDF7] font-bold text-sm truncate" title={event.name}>
                {event.name}
              </h2>
            </div>
            <button
              onClick={onSwitchGate}
              className="text-[#8EA399] hover:text-[#FFFDF7] text-xs font-mono bg-[#14211D]/80 border border-[#2D4D41] px-2.5 py-1 rounded"
            >
              Đổi cổng
            </button>
          </div>
        </div>

        {/* Central Viewfinder */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <Viewfinder size={260} isIdle={isIdle} />
        </div>

        {/* Bottom stack: dải quét gần đây + bộ đếm + nút thủ công */}
        <div
          className="absolute inset-x-0 z-10 flex flex-col-reverse gap-3 pb-3"
          style={{
            bottom: "var(--bottom-nav-height)",
            background: "linear-gradient(to top, #14211D 0%, rgba(20,33,29,0.85) 60%, transparent 100%)",
            paddingTop: "32px",
          }}
        >
          <div className="px-4 flex flex-col gap-3">
            {/* Counter */}
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-[#FFFDF7] font-black text-3xl font-mono tabular-nums">{checkedIn}</span>
              <span className="text-[#6B8A7D] text-xl font-bold font-mono tabular-nums">/ {total}</span>
              <span className="text-[#C7F36B] font-mono text-xs font-bold ml-1 uppercase">đã qua cổng</span>
            </div>

            {/* Manual check-in button — secondary action gọn gàng */}
            <button
              onClick={manualActions.openModal}
              className="w-full min-h-[48px] rounded-lg py-3 text-sm font-bold border border-[#2D4D41] bg-[#192C25] hover:bg-[#1F362E] active:scale-[0.98] text-[#FFFDF7] transition-all flex items-center justify-center gap-2"
            >
              <UserCheck size={18} weight="bold" className="text-[#FF5A36]" />
              Kiểm tra mã / CCCD thủ công
            </button>
          </div>

          <RecentScansStrip scans={scannerState.recentScans} />
        </div>
      </div>

      {/* ============================== DESKTOP (lg+) ============================== */}
      <div className="hidden lg:flex min-h-dvh bg-[#0D1613] flex-col">
        {/* Page header */}
        <header className="shrink-0 border-b border-[#233A31] bg-[#14211D] px-8 h-20 flex items-center justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF5A36] animate-pulse" />
              <h1 className="text-[#FFFDF7] font-black text-lg leading-tight truncate">
                Cổng kiểm soát — {gate.name}
              </h1>
            </div>
            <p className="text-[#6B8A7D] text-xs font-mono mt-0.5 truncate">{event.name}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-baseline gap-2 rounded-lg border border-[#2D4D41] bg-[#192C25] px-4 py-2">
              <span className="text-[#FFFDF7] font-black text-xl font-mono tabular-nums">{checkedIn}</span>
              <span className="text-[#6B8A7D] text-sm font-bold font-mono tabular-nums">/ {total}</span>
              <span className="text-[#C7F36B] font-mono text-xs font-bold ml-1 uppercase">
                {pct}% công suất
              </span>
            </div>
          </div>
        </header>

        {syncState.isOnline === false ||
        syncState.isSyncing ||
        syncState.syncComplete ||
        syncState.syncError ||
        syncState.pendingCount > 0 ? (
          <OfflineBanner
            isOnline={syncState.isOnline}
            pendingCount={syncState.pendingCount}
            isSyncing={syncState.isSyncing}
            syncedCount={syncState.syncedCount}
            totalQueued={syncState.totalQueued}
            syncComplete={syncState.syncComplete}
            syncError={syncState.syncError}
            onTapBanner={onOpenSyncDetail}
            onDismiss={syncActions.dismissSyncBanner}
          />
        ) : null}

        {/* Main console grid */}
        <div className="flex-1 min-h-0 grid grid-cols-[1fr_360px] gap-6 p-6 max-w-[1400px] w-full mx-auto">
          {/* Left: scan console */}
          <div className="flex flex-col gap-4 min-h-0">
            <div className="flex-1 min-h-[380px] rounded-2xl border border-[#233A31] bg-[#14211D] flex items-center justify-center relative overflow-hidden shadow-inner">
              <CameraPreview stream={camera.stream} />
              <div className="absolute inset-0 camera-noise opacity-20" />
              <CameraNotice status={camera.status} message={camera.message} onRetry={camera.start} />
              <Viewfinder size={280} isIdle={isIdle} />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-3">
              <button
                onClick={manualActions.openModal}
                className="min-h-[48px] rounded-lg py-3 text-sm font-bold border border-[#2D4D41] bg-[#192C25] hover:bg-[#1F362E] active:scale-[0.98] text-[#FFFDF7] transition-all flex items-center justify-center gap-2"
              >
                <UserCheck size={18} weight="bold" className="text-[#FF5A36]" />
                Kiểm tra mã / CCCD thủ công
              </button>
              <button
                onClick={onSwitchGate}
                className="min-h-[48px] rounded-lg px-5 text-sm font-mono font-bold border border-[#233A31] bg-[#14211D] hover:border-[#FF5A36] text-[#8EA399] hover:text-[#FFFDF7] transition-colors"
              >
                Đổi cổng
              </button>
            </div>

          </div>

          {/* Right: live activity */}
          <div className="flex flex-col gap-4 min-h-0">
            {/* Tiến độ cổng */}
            <div className="rounded-2xl border border-[#233A31] bg-[#14211D] p-5">
              <div className="text-[#6B8A7D] text-[11px] font-mono font-bold uppercase tracking-wider mb-2.5">
                Tiến độ soát vé
              </div>
              <div className="h-2 bg-[#192C25] rounded-full overflow-hidden mb-2.5 border border-[#233A31]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${pct}%`,
                    background: "linear-gradient(to right, #FF5A36, #C7F36B)",
                  }}
                />
              </div>
              <div className="flex justify-between text-xs font-mono text-[#8EA399]">
                <span>{checkedIn} đã vào</span>
                <span>{total} tổng dự kiến</span>
              </div>
            </div>

            {/* Hoạt động gần đây */}
            <div className="flex-1 min-h-0 rounded-2xl border border-[#233A31] bg-[#14211D] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#233A31] shrink-0 flex items-center justify-between">
                <h2 className="text-[#FFFDF7] font-bold text-sm">Hoạt động tại cổng</h2>
                <span className="text-[#6B8A7D] font-mono text-[10px] uppercase">
                  {scannerState.recentScans.length} lượt
                </span>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
                {scannerState.recentScans.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[#6B8A7D] text-xs font-mono py-8">
                    Chưa có lượt quét nào tại ca này
                  </div>
                ) : (
                  scannerState.recentScans.map((scan, i) => (
                    <ActivityRow key={scan.id} scan={scan} index={i} />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
