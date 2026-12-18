import { useState, useCallback } from "react";
import type { ScanHistoryEntry, ScanResponse } from "../models/types";
import { recordScan, getScanHistory } from "../models/api";

export type ScanState = "idle" | "scanning" | "success" | "offline_pending" | "duplicate" | "invalid" | "expired" | "wrong_geo" | "wrong_event" | "not_assigned" | "revoked" | "event_not_open" | "system_error";

export interface ScannerState {
  scanState: ScanState;
  lastScanResponse: ScanResponse | null;
  recentScans: ScanHistoryEntry[];
}

export interface ScannerActions {
  simulateScan: (token: string, gate: string, eventId: string) => Promise<void>;
  resetScan: () => void;
  loadRecentScans: () => Promise<void>;
  setDirectState: (state: ScanState, response?: ScanResponse) => void;
}

export function useScanner() {
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [lastScanResponse, setLastScanResponse] = useState<ScanResponse | null>(null);
  const [recentScans, setRecentScans] = useState<ScanHistoryEntry[]>([]);

  const loadRecentScans = useCallback(async () => {
    const history = await getScanHistory();
    setRecentScans(history.slice(0, 5));
  }, []);

  const simulateScan = useCallback(
    async (token: string, gate: string, eventId: string) => {
      setScanState("scanning");
      let response: ScanResponse;
      try {
        response = await recordScan(token, gate, eventId);
      } catch (error) {
        response = {
          result: "system_error",
          message: error instanceof Error ? error.message : "Không thể xử lý lượt quét trên thiết bị này.",
        };
      }
      setLastScanResponse(response);

      const nextState: ScanState =
        response.result === "success"
          ? "success"
          : response.result === "offline_pending"
            ? "offline_pending"
            : response.result === "duplicate"
              ? "duplicate"
              : response.result === "expired"
                ? "expired"
                : response.result === "wrong_geo"
                  ? "wrong_geo"
              : response.result === "wrong_event"
                ? "wrong_event"
              : response.result === "not_assigned"
                ? "not_assigned"
                  : response.result === "revoked"
                    ? "revoked"
                    : response.result === "event_not_open"
                      ? "event_not_open"
                    : response.result === "system_error"
                      ? "system_error"
                      : "invalid";

      setScanState(nextState);

      const history = await getScanHistory();
      setRecentScans(history.slice(0, 5));

      if (response.result === "success" || response.result === "offline_pending") {
        setTimeout(() => {
          setScanState("idle");
          setLastScanResponse(null);
        }, 2800);
      }
    },
    []
  );

  const resetScan = useCallback(() => {
    setScanState("idle");
    setLastScanResponse(null);
  }, []);

  const setDirectState = useCallback((state: ScanState, response?: ScanResponse) => {
    setScanState(state);
    if (response) {
      setLastScanResponse(response);
    } else {
      if (state === "success") {
        setLastScanResponse({
          result: "success",
          attendee: {
            id: "demo-attendee-01",
            fullName: "NGUYỄN VĂN AN",
            email: "an.nguyen@example.com",
            ticketCode: "TICK-VIP-999",
            ticketTypeName: "VIP ACCESS",
            checkInStatus: "checked_in",
          } as any,
        });
      } else if (state === "offline_pending") {
        setLastScanResponse({
          result: "offline_pending",
          message: "Đã lưu offline vào thiết bị",
        });
      } else if (state === "duplicate") {
        setLastScanResponse({
          result: "duplicate",
          message: "Mã vé đã được ghi nhận check-in trước đó lúc 19:42",
          attendee: {
            id: "demo-attendee-02",
            fullName: "TRẦN THỊ BẢO",
            email: "bao.tran@example.com",
            ticketCode: "TICK-STD-888",
            ticketTypeName: "STANDARD PASS",
            checkInStatus: "checked_in",
          } as any,
        });
      } else if (state === "invalid") {
        setLastScanResponse({
          result: "invalid",
          message: "Chữ ký HMAC không hợp lệ hoặc mã vé không tồn tại trong hệ thống.",
        });
      } else if (state === "system_error") {
        setLastScanResponse({
          result: "system_error",
          message: "Lỗi ghi sổ cơ sở dữ liệu IndexedDB trên thiết bị.",
        });
      }
    }
  }, []);

  if (typeof window !== "undefined" && import.meta.env.DEV) {
    (window as any).__setScanState = setDirectState;
  }

  return {
    state: { scanState, lastScanResponse, recentScans } as ScannerState,
    actions: { simulateScan, resetScan, loadRecentScans, setDirectState } as ScannerActions,
  };
}
