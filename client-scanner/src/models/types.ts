export interface Gate {
  name: string;
  code: string;
}

export interface GateStat {
  gate: string;
  gateName: string;
  checkedIn: number;
}

export interface EventStats {
  totalRegistered: number;
  totalCheckedIn: number;
  gateStats?: GateStat[];
}

export interface Event {
  id: string;
  name: string;
  description?: string;
  startAt: string;
  endAt: string;
  gates: Gate[];
  stats: EventStats;
}

export type AttendeeStatus = "registered" | "checked_in";

export interface Attendee {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  ticketTypeName: string;
  status: AttendeeStatus;
  checkInAt: string | null;
}

export type ScanResult = "success" | "offline_pending" | "duplicate" | "invalid" | "expired" | "wrong_geo" | "wrong_event" | "not_assigned" | "revoked" | "event_not_open" | "system_error";

export interface ScanHistoryEntry {
  id: string;
  eventId?: string;
  attendeeId?: string;
  attendeeName: string;
  ticketTypeName?: string;
  result: ScanResult;
  timestamp: string;
  gate: string;
  synced: boolean;
  isManual?: boolean;
  reason?: string;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  /** Danh sách eventId nhân viên này được Organizer gán — dùng để lọc
   * màn hình chọn sự kiện. Không có trong bản mock cũ vì mock chỉ có 1
   * nguồn sự kiện cố định; backend thật trả field này trong response
   * đăng nhập (xem User.model.js -> sanitizeUser()). */
  assignedEvents?: string[];
}

export interface ScanResponse {
  result: ScanResult;
  attendee?: Attendee;
  message?: string;
}
