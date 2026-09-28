import { useState, useCallback, useEffect, useRef } from "react";
import type { ScanHistoryEntry } from "../models/types";
import { getSyncQueue, syncPendingScans, type SyncRunSummary } from "../models/api";

export interface SyncQueueState {
  isOnline: boolean;
  pendingCount: number;
  syncedCount: number;
  totalQueued: number;
  isSyncing: boolean;
  syncComplete: boolean;
  syncQueue: ScanHistoryEntry[];
  lastSyncSummary: SyncRunSummary | null;
  syncError: string | null;
}

export interface SyncQueueActions {
  triggerSync: () => Promise<void>;
  refreshQueue: () => Promise<void>;
  dismissSyncBanner: () => void;
}

export function useSyncQueue() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncQueue, setSyncQueue] = useState<ScanHistoryEntry[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncedCount, setSyncedCount] = useState(0);
  const [totalQueued, setTotalQueued] = useState(0);
  const [syncComplete, setSyncComplete] = useState(false);
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncRunSummary | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncCompleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncingRef = useRef(false);

  const refreshQueue = useCallback(async () => {
    const queue = await getSyncQueue();
    setSyncQueue(queue);
  }, []);

  const triggerSync = useCallback(async () => {
    if (syncingRef.current) return;
    const queue = await getSyncQueue();
    if (queue.length === 0) return;
    syncingRef.current = true;
    setIsSyncing(true);
    setSyncedCount(0);
    setTotalQueued(queue.length);
    setSyncComplete(false);
    setSyncError(null);

    try {
      const summary = await syncPendingScans();
      if (summary) {
        setLastSyncSummary(summary);
        setSyncedCount(summary.acknowledged);
        if (summary.errors.length > 0) {
          setSyncError(summary.errors.join(" "));
          setSyncComplete(false);
        } else {
          setSyncComplete(true);
        }
      }
    } catch (err: unknown) {
      console.error("Lỗi đồng bộ:", err);
      setSyncError(err instanceof Error ? err.message : "Đồng bộ thất bại, sẽ thử lại sau.");
      setSyncComplete(false);
    } finally {
      // Đọc lại hàng đợi còn lại thực tế sau khi sync xong
      const remaining = await getSyncQueue();
      setSyncQueue(remaining);
      setIsSyncing(false);
      syncingRef.current = false;

      if (syncCompleteTimer.current) clearTimeout(syncCompleteTimer.current);
      syncCompleteTimer.current = setTimeout(() => setSyncComplete(false), 5000);
    }
  }, []);

  const dismissSyncBanner = useCallback(() => {
    setSyncComplete(false);
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncComplete(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [triggerSync]);

  useEffect(() => {
    refreshQueue();
  }, [refreshQueue]);

  useEffect(() => () => {
    if (syncCompleteTimer.current) clearTimeout(syncCompleteTimer.current);
  }, []);

  const pendingCount = syncQueue.length;

  return {
    state: {
      isOnline,
      pendingCount,
      syncedCount,
      totalQueued,
      isSyncing,
      syncComplete,
      syncQueue,
      lastSyncSummary,
      syncError,
    } as SyncQueueState,
    actions: { triggerSync, refreshQueue, dismissSyncBanner } as SyncQueueActions,
  };
}
