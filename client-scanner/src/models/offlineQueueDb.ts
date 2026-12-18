// client-scanner/src/models/offlineQueueDb.ts
//
// Module quản lý IndexedDB cho hàng đợi quét offline của Scanner PWA:
// - Thay thế localStorage để tránh nghẽn I/O và hạn chế dung lượng 5MB.
// - Tự động migrate dữ liệu cũ từ localStorage key `scanner_offline_queue_v1`.
// - Hỗ trợ giới hạn số lượng (2000 records), TTL (7 ngày), index theo ownerUserId và eventId.
// - Thao tác an toàn với IndexedDB transaction.

const DB_NAME = "qr_scanner_offline_db";
const DB_VERSION = 1;
const STORE_NAME = "offline_queue";

const LEGACY_STORAGE_KEY = "scanner_offline_queue_v1";
const DEVICE_ID_KEY = "scanner_device_id_v1";

const MAX_QUEUE_SIZE = 2000;
const RECORD_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

export interface QueuedOfflineScan {
  id: string; // clientScanId
  token: string;
  geo?: { lat: number; lng: number };
  gate: string;
  eventId: string;
  ownerUserId: string;
  deviceId: string;
  clientTimestamp: string;
  capturedAt: number;
}

let dbInstance: IDBDatabase | null = null;
let migrationCompleted = false;

/**
 * Lấy deviceId ổn định cho thiết bị hiện tại (sinh 1 lần và lưu lại).
 */
export function getStableDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "dev_fallback_memory";
  }
}

/**
 * Khởi tạo IndexedDB.
 */
export function openOfflineDatabase(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      return reject(new Error("IndexedDB không được hỗ trợ trên trình duyệt này."));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("by_owner", "ownerUserId", { unique: false });
        store.createIndex("by_event", "eventId", { unique: false });
        store.createIndex("by_time", "capturedAt", { unique: false });
      }
    };

    request.onsuccess = async (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      dbInstance.onclose = () => {
        dbInstance = null;
      };

      if (!migrationCompleted) {
        try {
          await migrateFromLocalStorage();
          await cleanupExpiredRecords();
          migrationCompleted = true;
        } catch (e) {
          console.warn("[offlineDb] Lỗi migration hoặc dọn dẹp:", e);
        }
      }

      resolve(dbInstance);
    };

    request.onerror = () => {
      reject(request.error || new Error("Không mở được IndexedDB offline."));
    };
  });
}

/**
 * Tự động chuyển các lượt quét cũ từ localStorage sang IndexedDB (chỉ chạy 1 lần).
 */
async function migrateFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return;

    const list = JSON.parse(raw);
    if (Array.isArray(list) && list.length > 0) {
      const db = await openOfflineDatabase();
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);

      const deviceId = getStableDeviceId();
      const now = Date.now();

      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item.token) continue;
        const entry: QueuedOfflineScan = {
          id: item.id || `migrated_${now}_${i}`,
          token: item.token,
          gate: item.gate || "",
          eventId: item.eventId || "",
          ownerUserId: item.ownerUserId || "legacy_user",
          deviceId: item.deviceId || deviceId,
          clientTimestamp: item.clientTimestamp || new Date(now).toISOString(),
          capturedAt: item.capturedAt || now,
        };
        store.put(entry);
      }

      await new Promise<void>((res, rej) => {
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });

      // Xoá key cũ sau khi chuyển thành công
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch (err) {
    console.warn("[offlineDb] Bỏ qua migration do dữ liệu cũ không hợp lệ:", err);
  }
}

/**
 * Dọn dẹp các bản ghi quá hạn (TTL > 7 ngày).
 */
export async function cleanupExpiredRecords(): Promise<number> {
  try {
    const db = await openOfflineDatabase();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const timeIndex = store.index("by_time");
    const cutoff = Date.now() - RECORD_TTL_MS;

    const range = IDBKeyRange.upperBound(cutoff);
    let deletedCount = 0;

    return new Promise((resolve) => {
      const req = timeIndex.openCursor(range);
      req.onsuccess = (e) => {
        const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          cursor.delete();
          deletedCount++;
          cursor.continue();
        } else {
          resolve(deletedCount);
        }
      };
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

/**
 * Thêm một lượt quét mới vào IndexedDB offline.
 */
export async function enqueueOfflineScan(
  scan: Omit<QueuedOfflineScan, "capturedAt" | "deviceId">
): Promise<void> {
  const db = await openOfflineDatabase();

  // Kiểm tra giới hạn số lượng
  const count = await getOfflineCount();
  if (count >= MAX_QUEUE_SIZE) {
    throw new Error(
      `Hàng đợi ngoại tuyến đã đạt giới hạn tối đa (${MAX_QUEUE_SIZE} lượt). Vui lòng kết nối mạng để đồng bộ trước khi quét tiếp.`
    );
  }

  const record: QueuedOfflineScan = {
    ...scan,
    deviceId: getStableDeviceId(),
    capturedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error("Không thể lưu lượt quét vào IndexedDB."));
  });
}

/**
 * Lấy danh sách lượt quét offline theo ownerUserId hoặc toàn bộ.
 */
export async function getOfflineScans(ownerUserId?: string): Promise<QueuedOfflineScan[]> {
  try {
    const db = await openOfflineDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);

      if (ownerUserId) {
        const index = store.index("by_owner");
        const req = index.getAll(IDBKeyRange.only(ownerUserId));
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      } else {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      }
    });
  } catch {
    return [];
  }
}

/**
 * Đếm tổng số bản ghi trong queue.
 */
export async function getOfflineCount(): Promise<number> {
  try {
    const db = await openOfflineDatabase();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

/**
 * Xoá danh sách các scan ID đã hoàn tất (terminal: processed hoặc rejected).
 */
export async function removeOfflineScans(scanIds: string[]): Promise<void> {
  if (scanIds.length === 0) return;
  try {
    const db = await openOfflineDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);

      for (const id of scanIds) {
        store.delete(id);
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn("[offlineDb] Lỗi xoá bản ghi đã đồng bộ:", e);
  }
}

/**
 * Kiểm tra xem có bản ghi ngoại tuyến của người dùng KHÁC đang bị kẹt hay không.
 */
export async function getOtherUserOrphanScans(currentUserId: string): Promise<QueuedOfflineScan[]> {
  const all = await getOfflineScans();
  return all.filter((s) => s.ownerUserId && s.ownerUserId !== currentUserId);
}

/**
 * Xoá toàn bộ hàng đợi của người dùng khác (chỉ gọi khi người dùng xác nhận handoff/xoá bỏ).
 */
export async function clearOtherUserOrphans(currentUserId: string): Promise<number> {
  const orphans = await getOtherUserOrphanScans(currentUserId);
  const ids = orphans.map((o) => o.id);
  await removeOfflineScans(ids);
  return ids.length;
}
