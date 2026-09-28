/**
 * media.ts — Bộ chuẩn hoá URL đa phương tiện cho Client Attendee
 * Sử dụng bộ ảnh sự kiện thực tế trong /assets/events/, ngăn chặn lỗi vỡ ảnh và HTML fallback.
 */

const BACKEND_BASE = import.meta.env.VITE_API_URL 
  ? import.meta.env.VITE_API_URL.replace(/\/api\/v1\/?$/, '') 
  : 'http://localhost:5000';

export const DEFAULT_EVENT_FALLBACK = '/assets/events/event-fallback.jpg';
export const TECH_SUMMIT_HERO_IMAGE = '/assets/events/tech-summit-hero.jpg';
export const WORKSHOP_AI_HALL_IMAGE = '/assets/events/workshop-ai-hall.jpg';
export const VENUE_REGISTRATION_GATE_IMAGE = '/assets/events/venue-registration-gate.jpg';
export const INNOVATION_KEYNOTE_IMAGE = '/assets/events/innovation-keynote.jpg';

export function resolveMediaUrl(rawUrl?: string | null, fallback = DEFAULT_EVENT_FALLBACK): string {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return fallback;
  }

  const trimmed = rawUrl.trim();

  // 1. Tuyệt đối http/https hoặc base64 data URI
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  // 2. Uploads từ backend storage
  if (trimmed.startsWith('/uploads/')) {
    return `${BACKEND_BASE}${trimmed}`;
  }

  // 3. Static assets trong client public folder
  if (trimmed.startsWith('/assets/')) {
    return trimmed;
  }

  // Nếu là relative path thông thường
  if (trimmed.startsWith('/')) {
    return trimmed;
  }

  return `/${trimmed}`;
}
