import React, { useState } from "react";
import type { SyncQueueState, SyncQueueActions } from "../../controllers/useSyncQueue";
import type { ScanHistoryEntry } from "../../models/types";
import { removeOfflineScans } from "../../models/offlineQueueDb";
import { Dialog } from "radix-ui";
import {
  CaretLeft,
  CloudArrowUp,
  WifiSlash,
  ArrowClockwise,
  Trash,
  ShieldCheck,
  CheckCircle,
  WarningCircle,
  XCircle,
  Clock
} from "@phosphor-icons/react";

interface Props {
  syncState: SyncQueueState;
  syncActions: SyncQueueActions;
  onBack: () => void;
}

const RESULT_LABELS: Record<string, { label: string; color: string }> = {
  success: { label: "Thành công", color: "#16845B" },
  offline_pending: { label: "Chờ đồng bộ", color: "#C97812" },
  duplicate: { label: "Quét trùng", color: "#C63D3D" },
  invalid: { label: "Không hợp lệ", color: "#C63D3D" },
  expired: { label: "Hết hạn", color: "#C97812" },
  wrong_geo: { label: "Sai vị trí", color: "#C97812" },
  revoked: { label: "Đã thu hồi", color: "#C63D3D" },
};

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function SyncDetailScreen({ syncState, syncActions, onBack }: Props) {
  const allEntries = syncState.syncQueue;
  const pendingEntries = allEntries.filter((e) => !e.synced);
  const syncedEntries = allEntries.filter((e) => e.synced);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-[#14211D] text-[#FFFDF7] flex flex-col font-sans">
      {/* Header */}
      <div
        className="px-5 pb-4 border-b border-[#20332D] bg-[#0E1714] flex items-center justify-between gap-4"
        style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Quay lại màn hình quét"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#1E2E29] border border-[#2B4039] text-[#FFFDF7] active:bg-[#20332D] cursor-pointer touch-target"
          >
            <CaretLeft size={20} weight="bold" />
          </button>
          <div>
            <h1 className="text-lg font-black tracking-tight">Hàng Đợi Ngoại Tuyến</h1>
            <div className="text-xs font-mono text-[#8E9893]">
              {pendingEntries.length} lượt chờ gửi lên server
            </div>
          </div>
        </div>

        <button
          onClick={() => syncActions.triggerSync()}
          disabled={syncState.isSyncing || !syncState.isOnline}
          className="px-3.5 py-2 rounded-xl bg-[#FF5A36] hover:bg-[#E84824] text-white text-xs font-mono font-bold uppercase tracking-wider disabled:opacity-40 flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-[0.98] touch-target"
        >
          <ArrowClockwise size={15} weight="bold" className={syncState.isSyncing ? "animate-spin" : ""} />
          {syncState.isSyncing ? "Đang gửi..." : "Đồng bộ ngay"}
        </button>
      </div>

      {/* Offline Status Warning */}
      {!syncState.isOnline && (
        <div className="mx-5 mt-4 bg-[#2B1D0B] border border-[#C97812]/40 rounded-xl p-3.5 flex items-center gap-3">
          <WifiSlash size={22} weight="bold" className="text-[#F59E0B] shrink-0" />
          <div>
            <div className="text-[#F59E0B] font-bold text-xs">Mất kết nối mạng Internet</div>
            <div className="text-[#D5CEBD] text-[11px] mt-0.5">
              Các lượt quét vẫn được lưu trong IndexedDB v2. Tự động đồng bộ khi có kết nối trở lại.
            </div>
          </div>
        </div>
      )}

      {/* Queue Statistics Metric Bar */}
      <div className="mx-5 mt-4 grid grid-cols-3 gap-2.5">
        <div className="bg-[#1E2E29] border border-[#2B4039] rounded-xl p-3 text-center">
          <div className="text-[10px] font-mono uppercase text-[#8E9893]">Chờ gửi</div>
          <div className="text-xl font-mono font-black text-[#F59E0B] mt-0.5">
            {pendingEntries.length}
          </div>
        </div>
        <div className="bg-[#1E2E29] border border-[#2B4039] rounded-xl p-3 text-center">
          <div className="text-[10px] font-mono uppercase text-[#8E9893]">Đã xác nhận</div>
          <div className="text-xl font-mono font-black text-[#C7F36B] mt-0.5">
            {syncedEntries.length}
          </div>
        </div>
        <div className="bg-[#1E2E29] border border-[#2B4039] rounded-xl p-3 text-center">
          <div className="text-[10px] font-mono uppercase text-[#8E9893]">Tổng bộ nhớ</div>
          <div className="text-xl font-mono font-black text-[#FFFDF7] mt-0.5">
            {allEntries.length}
          </div>
        </div>
      </div>

      {/* Entries List */}
      <div className="flex-1 px-5 py-4 space-y-3 overflow-y-auto">
        <div className="flex items-center justify-between text-xs font-mono text-[#8E9893] pb-1">
          <span>LỊCH SỬ LƯỢT QUÉT THIẾT BỊ ({allEntries.length})</span>
          {syncedEntries.length > 0 && (
            <button
              onClick={() => setClearDialogOpen(true)}
              className="text-[#C63D3D] hover:underline flex items-center gap-1 cursor-pointer font-bold"
            >
              <Trash size={13} /> Dọn dẹp bản ghi đã gửi
            </button>
          )}
        </div>

        {allEntries.length === 0 ? (
          <div className="bg-[#1E2E29] border border-[#2B4039] rounded-2xl p-10 text-center space-y-2">
            <CloudArrowUp size={36} className="text-[#8E9893] mx-auto" />
            <div className="text-sm font-bold text-[#FFFDF7]">Hàng đợi ngoại tuyến đang trống</div>
            <p className="text-xs text-[#8E9893]">
              Mọi lượt quét sẽ xuất hiện tại đây trước khi được gửi lên server.
            </p>
          </div>
        ) : (
          <div className="bg-[#1E2E29] border border-[#2B4039] rounded-2xl divide-y divide-[#2B4039] overflow-hidden">
            {allEntries.map((entry) => {
              const rCfg = RESULT_LABELS[entry.result] ?? { label: entry.result, color: "#8E9893" };
              return (
                <div key={entry.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-sm text-[#FFFDF7]">{entry.attendeeName}</div>
                    <div className="flex items-center gap-2 mt-1 text-[#8E9893] font-mono text-[11px]">
                      <span style={{ color: rCfg.color }} className="font-bold">
                        {rCfg.label}
                      </span>
                      <span>·</span>
                      <span>{formatDateTime(entry.timestamp)}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border ${
                      entry.synced
                        ? "bg-[#EAF6F0]/15 text-[#C7F36B] border-[#C7F36B]/30"
                        : "bg-[#2B1D0B] text-[#F59E0B] border-[#F59E0B]/30"
                    }`}
                  >
                    {entry.synced ? "ĐÃ XÁC NHẬN" : "CHỜ GỬI"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Radix Dialog for Clear Queue Confirmation */}
      <Dialog.Root open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs" />
          <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-[#1E2E29] border border-[#2B4039] rounded-2xl p-6 shadow-2xl w-[90vw] max-w-sm text-center space-y-4 text-[#FFFDF7]">
            <div className="w-12 h-12 rounded-full bg-[#C63D3D]/20 text-[#FF6B6B] flex items-center justify-center mx-auto">
              <Trash size={28} weight="bold" />
            </div>
            <Dialog.Title className="text-lg font-black">
              Dọn Dẹp Bản Ghi Đã Gửi?
            </Dialog.Title>
            <Dialog.Description className="text-xs text-[#8E9893] leading-relaxed">
              Thao tác này chỉ xóa các bản ghi đã được server xác nhận thành công khỏi bộ nhớ máy để giải phóng dung lượng. Các bản ghi đang chờ gửi sẽ được bảo toàn nguyên vẹn.
            </Dialog.Description>
            <div className="flex gap-2 pt-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="flex-1 py-3 text-xs font-mono font-bold rounded-xl border border-[#2B4039] bg-[#14211D] text-[#FFFDF7] hover:bg-[#20332D] cursor-pointer touch-target"
                >
                  Hủy bỏ
                </button>
              </Dialog.Close>
              <button
                type="button"
                onClick={async () => {
                  if (syncedEntries.length > 0) {
                    await removeOfflineScans(syncedEntries.map((e) => e.id));
                  }
                  await syncActions.refreshQueue();
                  setClearDialogOpen(false);
                }}
                className="flex-1 py-3 text-xs font-mono font-bold rounded-xl bg-[#FF5A36] hover:bg-[#E84824] text-white cursor-pointer touch-target"
              >
                Xác nhận dọn dẹp
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
