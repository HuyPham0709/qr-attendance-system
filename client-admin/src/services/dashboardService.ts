import { get } from './api';
import type { ScanOutcome } from '../utils/scanResults';

export interface DashboardActivity {
  logId: string;
  eventId: string;
  name: string;
  time: string;
  createdAt: string;
  gate: string;
  result: ScanOutcome;
  errorMessage?: string;
}

export interface DashboardStats {
  organizationName: string;
  totalRegistered: number;
  totalCheckedIn: number;
  attendanceRate: string;
  revokedCount: number;
  recentActivity: DashboardActivity[];
}

export interface SystemStats {
  totalOrgs: number;
  totalEvents: number;
  pendingOrgs: number;
  lockedOrgs: number;
  activeOrgs: number;
}

export async function getOrganizerStats(eventId?: string): Promise<DashboardStats> {
  return get<DashboardStats>(`/api/dashboard/stats${eventId ? `?eventId=${encodeURIComponent(eventId)}` : ''}`);
}

export async function getSystemStats(): Promise<SystemStats> {
  return get<SystemStats>('/api/dashboard/system-stats');
}
