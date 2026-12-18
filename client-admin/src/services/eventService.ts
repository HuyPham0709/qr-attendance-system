import { get, post, patch, del } from './api';

export interface EventItem {
  _id: string;
  __v: number;
  name: string;
  description?: string;
  banner?: string;
  videoUrl?: string;
  gallery?: string[];
  highlights?: string[];
  agenda?: Array<{ time?: string; title: string; description?: string }>;
  organizerInfo?: { name?: string; logo?: string; description?: string };
  tags?: string[];
  reviewStatus?: 'draft' | 'pending' | 'approved' | 'rejected';
  organizationName?: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewReason?: string;
  reviewHistory?: Array<{ action: string; actorId: string; at: string; reason?: string }>;
  status: 'draft' | 'published' | 'ongoing' | 'completed' | 'cancelled';
  startAt: string;
  endAt: string;
  location: {
    address: string;
    geo?: { lat: number; lng: number };
    geoFenceRadiusMeters?: number;
  };
  settings: {
    allowMultipleCheckIn: boolean;
    requireGeoFence: boolean;
    qrTokenTTLMinutes: number;
    checkInWindowMinutes: number;
    checkInOpensAt?: string | null;
    checkInClosesAt?: string | null;
  };
  gates: Array<{ name: string; code?: string }>;
  stats: {
    totalRegistered: number;
    totalCheckedIn: number;
  };
  organizationId: string;
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string;
  cancelledBy?: string;
}

export interface EventsResponse {
  data: EventItem[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export async function listEvents(params?: { page?: number; limit?: number; status?: string; reviewStatus?: string }): Promise<EventsResponse> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.status) query.set('status', params.status);
  if (params?.reviewStatus) query.set('reviewStatus', params.reviewStatus);
  return get<EventsResponse>(`/api/events?${query.toString()}`);
}

export async function getEventById(id: string): Promise<EventItem> {
  return get<EventItem>(`/api/events/${id}`);
}

export async function createEvent(data: Partial<EventItem>): Promise<EventItem> {
  return post<EventItem>('/api/events', data);
}

export async function updateEvent(id: string, data: Partial<EventItem>): Promise<EventItem> {
  return patch<EventItem>(`/api/events/${id}`, data);
}

export async function deleteEvent(id: string): Promise<{ message: string }> {
  return del<{ message: string }>(`/api/events/${id}`);
}

export interface CheckInWindowInput {
  checkInWindowMinutes?: number;
  checkInOpensAt?: string | null; // null = xóa ghi đè, dùng mặc định
  checkInClosesAt?: string | null;
}
export const updateCheckInWindow = (id: string, data: CheckInWindowInput) => patch<EventItem>(`/api/events/${id}/checkin-window`, data);

export const submitEvent = (event: EventItem) => post<EventItem>(`/api/events/${event._id}/submit`, { expectedUpdatedAt: event.updatedAt, expectedVersion: event.__v });
export const withdrawEvent = (event: EventItem) => post<EventItem>(`/api/events/${event._id}/withdraw`, { expectedUpdatedAt: event.updatedAt, expectedVersion: event.__v });
export const reviewEvent = (event: EventItem, decision: 'approved' | 'rejected', reason: string) => post<EventItem>(`/api/events/${event._id}/review`, { decision, reason, expectedUpdatedAt: event.updatedAt, expectedVersion: event.__v });
