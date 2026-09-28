interface Props {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  syncedCount: number;
  totalQueued: number;
  syncComplete: boolean;
  syncError: string | null;
  onTapBanner: () => void;
  onDismiss: () => void;
}

export default function OfflineBanner({
  isOnline,
  pendingCount,
  isSyncing,
  syncedCount,
  totalQueued,
  syncComplete,
  syncError,
  onTapBanner,
  onDismiss,
}: Props) {
  if (isOnline && !isSyncing && !syncComplete && !syncError && pendingCount === 0) return null;

  const isOffline = !isOnline;

  let bg = "";
  let text = "";

  if (syncError) {
    bg = "bg-red-600";
    text = `Đồng bộ chưa hoàn tất — ${pendingCount} lượt vẫn được giữ trên máy`;
  } else if (isOffline) {
    bg = "bg-amber-500";
    text =
      pendingCount > 0
        ? `OFFLINE — ${pendingCount} lượt soát đang chờ đồng bộ`
        : "OFFLINE — Không có kết nối mạng";
  } else if (isSyncing) {
    bg = "bg-green-500";
    text = `Đang đồng bộ... ${syncedCount}/${totalQueued}`;
  } else if (syncComplete) {
    bg = "bg-green-600";
    text = "Đồng bộ hoàn tất";
  } else {
    return null;
  }

  return (
    <button
      onClick={isOffline || isSyncing || Boolean(syncError) ? onTapBanner : onDismiss}
      aria-label={syncError || text}
      className={`${bg} w-full px-4 py-2.5 flex items-center justify-between gap-2 transition-all duration-200 hover:brightness-110 animate-card-in`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isOffline || syncError ? (
          <svg className="w-4 h-4 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="1" y1="1" x2="23" y2="23" />
            <path d="M16.72 11.06A10.94 10.94 0 0119 12.55M5 12.55a10.94 10.94 0 015.17-2.39M10.71 5.05A16 16 0 0122.56 9M1.42 9a15.91 15.91 0 014.7-2.88M8.53 16.11a6 6 0 016.95 0M12 20h.01" />
          </svg>
        ) : (
          <svg className="w-4 h-4 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="1 4 1 10 7 10" />
            <path d="M3.51 15a9 9 0 102.13-9.36L1 10" />
          </svg>
        )}
        <span className="text-white text-sm font-bold truncate">{text}</span>
      </div>

      {isSyncing && totalQueued > 0 && (
        <div className="shrink-0 w-24 h-1.5 bg-white/30 rounded-full overflow-hidden">
          <div
            className="h-full bg-white rounded-full transition-all duration-300"
            style={{ width: `${(syncedCount / totalQueued) * 100}%` }}
          />
        </div>
      )}

      {(isOffline || syncComplete || syncError) && (
        <svg className="w-4 h-4 text-white/70 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      )}
    </button>
  );
}
