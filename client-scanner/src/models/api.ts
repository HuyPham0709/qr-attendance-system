// client-scanner/src/models/api.ts
//
// Lớp API và quản lý dữ liệu offline cho Scanner PWA:
// - Xác thực HttpOnly Cookie (credentials: 'include').
// - Hàng đợi offline lưu trữ trong IndexedDB qua offlineQueueDb.ts (thay thế localStorage).
// - Gắn ownerUserId, eventId, gate, deviceId ổn định cho từng lượt quét.
// - Chỉ xoá hàng đợi local khi server xác nhận trạng thái terminal (processed hoặc rejected).
// - Không tự động đồng bộ lượt quét của tài khoản khác khi đổi user trên máy dùng chung.

import {
  Event,
  Attendee,
  ScanHistoryEntry,
  StaffUser,
  ScanResponse,
  ScanResult,
} from "./types";
import {
  enqueueOfflineScan,
  getOfflineScans,
  removeOfflineScans,
  getOtherUserOrphanScans,
  clearOtherUserOrphans,
  getStableDeviceId,
  QueuedOfflineScan,
} from "./offlineQueueDb";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

const STORAGE_KEY_SESSION = "scanner_session_v1";

export class ApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  if (!API_BASE) {
    throw new ApiError(
      "Thiếu cấu hình VITE_API_URL — tạo file .env từ .env.example rồi restart dev server.",
      "MISSING_API_URL"
    );
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method || "GET",
      credentials: "include", // Gửi kèm cookie accessToken/refreshToken httpOnly
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Không kết nối được tới server. Kiểm tra mạng và VITE_API_URL.",
      "NETWORK_ERROR"
    );
  }

  const json = await res.json().catch(() => null);

  if (!res.ok || !json || json.success === false) {
    throw new ApiError(
      json?.message || `Yêu cầu thất bại (HTTP ${res.status})`,
      json?.code || "UNKNOWN_ERROR"
    );
  }

  return json.data as T;
}

// ---------------------------------------------------------------------------
// Session — cache hiển thị
// ---------------------------------------------------------------------------

interface SessionUser extends StaffUser {
  assignedEvents: string[];
}

let currentUser: SessionUser | null = null;
let activeEventId: string | null = null;
const geoRequiredByEvent = new Map<string, boolean>();

function restoreSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_SESSION);
    if (raw) currentUser = JSON.parse(raw);
  } catch {
    currentUser = null;
  }
}
restoreSession();

function saveSession(user: SessionUser) {
  currentUser = user;
  try {
    sessionStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(user));
  } catch {
    /* no-op */
  }
}

function clearSession() {
  currentUser = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY_SESSION);
  } catch {
    /* no-op */
  }
}

export function setActiveEventContext(eventId: string | null, _gateCode: string | null) {
  activeEventId = eventId;
}

// ---------------------------------------------------------------------------
// Mapping: shape backend -> shape app đang dùng
// ---------------------------------------------------------------------------

function mapEvent(raw: any): Event {
  geoRequiredByEvent.set(String(raw._id ?? raw.id), Boolean(raw.settings?.requireGeoFence));
  return {
    id: raw._id,
    name: raw.name,
    description: raw.description || undefined,
    startAt: raw.startAt,
    endAt: raw.endAt,
    gates: Array.isArray(raw.gates) ? raw.gates.map((g: any) => ({ name: g.name, code: g.code })) : [],
    stats: {
      totalRegistered: raw.stats?.totalRegistered ?? 0,
      totalCheckedIn: raw.stats?.totalCheckedIn ?? 0,
    },
  };
}

function mapAttendee(raw: any): Attendee {
  const isCheckedIn = Boolean(raw.checkIn?.isCheckedIn) || raw.status === "checked_in";
  return {
    id: raw._id ?? raw.id,
    fullName: raw.fullName,
    email: raw.email,
    phone: raw.phone || undefined,
    ticketTypeName: raw.ticketTypeId?.name || raw.ticketType?.name || "Chưa rõ loại vé",
    status: isCheckedIn ? "checked_in" : "registered",
    checkInAt: raw.checkIn?.checkInAt || null,
  };
}

function mapScanSuccessAttendee(raw: any): Attendee {
  return {
    id: raw.attendeeId,
    fullName: raw.fullName,
    email: "",
    ticketTypeName: "",
    status: "checked_in",
    checkInAt: raw.checkIn?.checkInAt || new Date().toISOString(),
  };
}

function mapErrorCodeToScanResult(code: string): ScanResult {
  const c = code.toUpperCase();
  if (c.includes("DUPLICATE")) return "duplicate";
  if (c === "EXPIRED_QR") return "expired";
  if (c === "WRONG_GEO") return "wrong_geo";
  if (c === "WRONG_EVENT") return "wrong_event";
  if (c === "EVENT_NOT_ASSIGNED") return "not_assigned";
  if (c === "REVOKED") return "revoked";
  if (c === "EVENT_NOT_OPEN" || c === "EVENT_CANCELLED" || c === "ORGANIZATION_LOCKED") return "event_not_open";
  return "invalid";
}

function mapCheckInLog(raw: any): ScanHistoryEntry {
  return {
    id: raw._id,
    attendeeId: typeof raw.attendeeId === "object" ? raw.attendeeId?._id : raw.attendeeId,
    attendeeName:
      (typeof raw.attendeeId === "object" && raw.attendeeId?.fullName) || "Không xác định",
    ticketTypeName:
      typeof raw.attendeeId === "object"
        ? raw.attendeeId?.ticketTypeId?.name || raw.attendeeId?.ticketType?.name
        : undefined,
    result: (raw.result as ScanResult) || "invalid",
    timestamp: raw.clientTimestamp || raw.createdAt || new Date().toISOString(),
    gate: raw.gate || "Chưa rõ cổng",
    synced: true,
  };
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function login(
  email: string,
  pass: string
): Promise<StaffUser> {
  const data = await request<any>("/api/auth/login", {
    method: "POST",
    body: { email: email.trim(), password: pass },
  });

  const user: SessionUser = {
    id: data.user.id || data.user._id,
    name: data.user.fullName || data.user.name || "Nhân viên soát vé",
    email: data.user.email,
    assignedEvents: Array.isArray(data.user.assignedEvents) ? data.user.assignedEvents : [],
  };
  saveSession(user);
  return user;
}

export const getEvents = fetchAssignedEvents;

export async function verify2FA(otp: string): Promise<StaffUser> {
  const data = await request<any>("/api/auth/verify-2fa", {
    method: "POST",
    body: { token: otp.trim() },
  });
  const user: SessionUser = {
    id: data.user.id || data.user._id,
    name: data.user.fullName || data.user.name || "Nhân viên soát vé",
    email: data.user.email,
    assignedEvents: Array.isArray(data.user.assignedEvents) ? data.user.assignedEvents : [],
  };
  saveSession(user);
  return user;
}

export async function logout(): Promise<void> {
  try {
    await request("/api/auth/logout", { method: "POST" });
  } finally {
    clearSession();
  }
}

export function getCurrentUser(): StaffUser | null {
  return currentUser;
}

export async function fetchAssignedEvents(): Promise<Event[]> {
  // assignedEvents trong sessionStorage chỉ là cache lúc đăng nhập. Khi
  // Organizer đổi ca trực, lấy danh sách mới đã lọc quyền từ backend để
  // không giữ sự kiện đã hủy hoặc bỏ sót sự kiện vừa được phân công.
  const response = await request<{ data: any[] }>(
    "/api/events?status=published,ongoing&limit=100"
  );
  return response.data.map(mapEvent);
}

export async function getAttendeesForEvent(eventId: string): Promise<Attendee[]> {
  const res = await request<{ data: any[] }>(`/api/attendees?eventId=${eventId}&limit=100`);
  return res.data.map(mapAttendee);
}

export async function searchAttendees(query: string): Promise<Attendee[]> {
  const q = query.trim();
  if (!q || !activeEventId) return [];
  const res = await request<{ data: any[] }>(
    `/api/attendees?eventId=${activeEventId}&search=${encodeURIComponent(q)}&limit=20`
  );
  return res.data.map(mapAttendee);
}

// ---------------------------------------------------------------------------
// Scan / manual check-in
// ---------------------------------------------------------------------------

export async function recordScan(token: string, gate: string, eventId: string): Promise<ScanResponse> {
  const scanId = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const deviceId = getStableDeviceId();
  let geo: { lat: number; lng: number } | undefined;
  if (geoRequiredByEvent.get(eventId)) {
    try {
      geo = await new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error('Thiết bị không hỗ trợ định vị.'));
        navigator.geolocation.getCurrentPosition(
          position => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
          () => reject(new Error('Cần cho phép vị trí để soát vé tại sự kiện này.')),
          { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
        );
      });
    } catch (error) {
      return { result: 'wrong_geo', message: error instanceof Error ? error.message : 'Không xác định được vị trí.' };
    }
  }

  const queueForLater = async (): Promise<ScanResponse> => {
    try {
      await enqueueOfflineScan({
        id: scanId,
        token,
        geo,
        gate,
        eventId,
        ownerUserId: currentUser?.id || "anonymous_staff",
        clientTimestamp: new Date().toISOString(),
      });
      return {
        result: "offline_pending",
        message: "Đã lưu vào bộ nhớ an toàn của máy — Chờ xác thực tự động khi có kết nối mạng.",
      };
    } catch (storageErr) {
      return {
        result: "system_error",
        message: storageErr instanceof Error ? storageErr.message : "Lỗi lưu trữ ngoại tuyến trên thiết bị.",
      };
    }
  };

  if (!navigator.onLine) {
    return await queueForLater();
  }

  try {
    const data = await request<any>("/api/checkin/scan", {
      method: "POST",
      body: {
        clientScanId: scanId,
        token,
        geo,
        eventId,
        gate,
        deviceId,
        clientTimestamp: new Date().toISOString(),
      },
    });
    return { result: "success", attendee: mapScanSuccessAttendee(data) };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.code === "NETWORK_ERROR") return await queueForLater();
      return { result: mapErrorCodeToScanResult(err.code), message: err.message };
    }
    return { result: "invalid" };
  }
}

export async function recordManualCheckIn(
  attendeeId: string,
  reason: string,
  gate: string,
  _eventId: string
): Promise<ScanResponse> {
  const scanId = `man_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const deviceId = getStableDeviceId();

  try {
    const data = await request<any>("/api/checkin/manual", {
      method: "POST",
      body: {
        clientScanId: scanId,
        attendeeId,
        reason,
        gate,
        deviceId,
        clientTimestamp: new Date().toISOString(),
      },
    });
    return { result: "success", attendee: mapScanSuccessAttendee(data) };
  } catch (err) {
    if (err instanceof ApiError) {
      return { result: mapErrorCodeToScanResult(err.code), message: err.message };
    }
    return { result: "invalid" };
  }
}

// ---------------------------------------------------------------------------
// Lịch sử quét & hàng đợi đồng bộ
// ---------------------------------------------------------------------------

export async function getScanHistory(): Promise<ScanHistoryEntry[]> {
  if (!activeEventId) return [];
  try {
    const res = await request<{ data: any[] }>(
      `/api/checkin/logs?eventId=${activeEventId}&limit=20`
    );
    const serverLogs = res.data.map(mapCheckInLog);

    // Ghép các lượt đang chờ đồng bộ từ IndexedDB
    const queue = await getOfflineScans(currentUser?.id);
    const eventQueue = queue.filter((q) => q.eventId === activeEventId);
    const queuedEntries: ScanHistoryEntry[] = eventQueue.map((q) => ({
      id: q.id,
      attendeeName: "Đã lưu offline (Chờ sync)",
      result: "offline_pending",
      timestamp: q.clientTimestamp,
      gate: q.gate,
      synced: false,
    }));
    return [...queuedEntries.reverse(), ...serverLogs];
  } catch {
    return [];
  }
}

export async function getSyncQueue(): Promise<ScanHistoryEntry[]> {
  const queue = await getOfflineScans(currentUser?.id);
  return queue.map((q) => ({
    id: q.id,
    eventId: q.eventId,
    attendeeName: "Đã lưu offline (Chờ sync)",
    result: "offline_pending",
    timestamp: q.clientTimestamp,
    gate: q.gate,
    synced: false,
  }));
}

/**
 * Kiểm tra xem thiết bị có lượt quét của tài khoản khác cần handoff hay không.
 */
export async function checkDeviceOrphans(): Promise<{ hasOrphans: boolean; count: number; otherUsers: string[] }> {
  if (!currentUser?.id) return { hasOrphans: false, count: 0, otherUsers: [] };
  const orphans = await getOtherUserOrphanScans(currentUser.id);
  const users = Array.from(new Set(orphans.map((o) => o.ownerUserId)));
  return {
    hasOrphans: orphans.length > 0,
    count: orphans.length,
    otherUsers: users,
  };
}

export { clearOtherUserOrphans };

export interface SyncBatchResultItem {
  syncQueueId: string;
  clientScanId: string;
  status: "processed" | "rejected" | "retryable" | "failed";
  outcome: string;
  terminal?: boolean;
  message: string;
}

export interface SyncBatchResponse {
  queued: number;
  total: number;
  processed: number;
  rejected?: number;
  retryable?: number;
  failed: number;
  terminalClientScanIds?: string[];
  retryableClientScanIds?: string[];
  results: SyncBatchResultItem[];
}

export interface SyncRunSummary extends SyncBatchResponse {
  submitted: number;
  acknowledged: number;
  groups: number;
  errors: string[];
}

let syncInFlight: Promise<SyncRunSummary | null> | null = null;

/**
 * Đồng bộ hàng đợi offline của user hiện tại lên server:
 * - Chỉ đồng bộ lượt quét của chính user đang đăng nhập.
 * - Chỉ xoá local records khi server xác nhận terminal (processed hoặc rejected).
 * - Giữ lại records retryable để đồng bộ tiếp khi mạng ổn định.
 */
export function syncPendingScans(): Promise<SyncRunSummary | null> {
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const currentUserId = currentUser?.id;
    if (!currentUserId) return null;

    // Kiểm tra orphan scans của tài khoản khác
    const orphans = await getOtherUserOrphanScans(currentUserId);

    const snapshot = await getOfflineScans(currentUserId);
    if (snapshot.length === 0 && orphans.length === 0) return null;

    const aggregate: SyncRunSummary = {
      submitted: snapshot.length,
      acknowledged: 0,
      groups: 0,
      queued: 0,
      total: 0,
      processed: 0,
      failed: 0,
      results: [],
      errors: [],
    };

    if (orphans.length > 0) {
      aggregate.errors.push(
        `Phát hiện ${orphans.length} lượt quét của tài khoản khác trên máy này. Hãy đăng nhập tài khoản tương ứng để đồng bộ hoặc vào Cài đặt để bàn giao.`
      );
    }

    if (snapshot.length === 0) return aggregate;

    const groups = new Map<string, QueuedOfflineScan[]>();
    for (const scan of snapshot) {
      if (!scan.eventId) continue;
      const key = `${scan.eventId}\u0000${scan.gate}`;
      const group = groups.get(key) ?? [];
      group.push(scan);
      groups.set(key, group);
    }

    aggregate.groups = groups.size;
    const deviceId = getStableDeviceId();

    for (const batch of groups.values()) {
      const { eventId, gate } = batch[0];
      try {
        const response = await request<SyncBatchResponse>("/api/checkin/sync", {
          method: "POST",
          body: {
            eventId,
            gate: gate || undefined,
            deviceId,
            records: batch.map((scan) => ({
              clientScanId: scan.id,
              token: scan.token,
              geo: scan.geo,
              clientTimestamp: scan.clientTimestamp,
            })),
          },
        });

        // Chỉ xoá các scanId có trạng thái TERMINAL (server đã commit xong hoặc từ chối vĩnh viễn)
        let terminalIds: string[] = [];
        if (Array.isArray(response.terminalClientScanIds)) {
          terminalIds = response.terminalClientScanIds;
        } else {
          terminalIds = (response.results || [])
            .filter((r) => r.terminal || r.status === "processed" || r.status === "rejected")
            .map((r) => r.clientScanId);
        }

        if (terminalIds.length > 0) {
          await removeOfflineScans(terminalIds);
          aggregate.acknowledged += terminalIds.length;
        }

        aggregate.queued += response.queued || 0;
        aggregate.total += response.total || 0;
        aggregate.processed += response.processed || 0;
        aggregate.failed += response.failed || 0;
        aggregate.results.push(...(response.results || []));

        if (terminalIds.length !== batch.length) {
          const retryCount = batch.length - terminalIds.length;
          aggregate.errors.push(
            `Cổng ${gate || "chung"}: ${retryCount} lượt gặp lỗi tạm thời, được giữ an toàn trên máy để tự động thử lại.`
          );
        }
      } catch (error) {
        // Lỗi 5xx, mất mạng giữa chừng, v.v. -> toàn bộ batch được giữ nguyên trong IndexedDB
        aggregate.errors.push(
          `Cổng ${gate || "chung"}: ${error instanceof Error ? error.message : "Đồng bộ thất bại, sẽ thử lại sau."}`
        );
      }
    }

    return aggregate;
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
