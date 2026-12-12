import type {BackendTechnician} from './technicians';

export interface BackendSchedule {
  id: string;
  company_id: string;
  work_order_id: string;
  technician_id?: string;
  team_id?: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  status: 'Scheduled' | 'Rescheduled' | 'Cancelled';
  created_at: string;
  updated_at: string;
  cancelled_at?: string;
}

export interface ScheduleListResponse {
  schedules: BackendSchedule[];
  total: number;
}

export interface BackendDispatchBoardItem {
  technician: BackendTechnician;
  schedules: BackendSchedule[];
}

export interface BackendCalendarEvent {
  id: string;
  work_order_id: string;
  title: string;
  technician_id?: string;
  team_id?: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  status: string;
  priority: string;
}

async function request<T>(path: string, accessToken: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {...options, credentials: 'include', headers});
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = payload as {error?: {message?: string}};
    throw new Error(error.error?.message ?? `Request failed with HTTP ${response.status}`);
  }
  return payload as T;
}

export function createSchedule(accessToken: string, input: {
  workOrderId: string;
  technicianId?: string;
  teamId?: string;
  scheduledDate: string;
  startTime: string;
  endTime?: string;
  companyId?: string;
}): Promise<BackendSchedule> {
  return request('/api/v1/schedules', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ...(input.companyId ? {company_id: input.companyId} : {}),
      work_order_id: input.workOrderId,
      ...(input.technicianId ? {technician_id: input.technicianId} : {}),
      ...(input.teamId ? {team_id: input.teamId} : {}),
      scheduled_date: input.scheduledDate,
      start_time: input.startTime,
      ...(input.endTime ? {end_time: input.endTime} : {}),
    }),
  });
}

export function listSchedules(accessToken: string, filters: {
  workOrderId?: string;
  technicianId?: string;
  teamId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
} = {}): Promise<ScheduleListResponse> {
  const params = new URLSearchParams();
  if (filters.workOrderId) params.set('work_order_id', filters.workOrderId);
  if (filters.technicianId) params.set('technician_id', filters.technicianId);
  if (filters.teamId) params.set('team_id', filters.teamId);
  if (filters.status) params.set('status', filters.status);
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  params.set('limit', '100');
  return request(`/api/v1/schedules?${params.toString()}`, accessToken);
}

export function getSchedule(accessToken: string, id: string): Promise<BackendSchedule> {
  return request(`/api/v1/schedules/${encodeURIComponent(id)}`, accessToken);
}

export function updateSchedule(accessToken: string, id: string, input: {
  technicianId?: string;
  teamId?: string;
  scheduledDate?: string;
  startTime?: string;
  endTime?: string;
}): Promise<BackendSchedule> {
  return request(`/api/v1/schedules/${encodeURIComponent(id)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({
      ...(input.technicianId !== undefined ? {technician_id: input.technicianId} : {}),
      ...(input.teamId !== undefined ? {team_id: input.teamId} : {}),
      ...(input.scheduledDate !== undefined ? {scheduled_date: input.scheduledDate} : {}),
      ...(input.startTime !== undefined ? {start_time: input.startTime} : {}),
      ...(input.endTime !== undefined ? {end_time: input.endTime} : {}),
    }),
  });
}

export function cancelSchedule(accessToken: string, id: string): Promise<BackendSchedule> {
  return request(`/api/v1/schedules/${encodeURIComponent(id)}`, accessToken, {method: 'DELETE'});
}

export function getScheduleCalendar(accessToken: string, filters: {startDate?: string; endDate?: string} = {}) {
  const params = new URLSearchParams();
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  return request<{events: BackendCalendarEvent[]; total: number}>(`/api/v1/schedules/calendar?${params.toString()}`, accessToken);
}

export function getDispatchBoard(accessToken: string, date?: string): Promise<{
  dispatch_board: BackendDispatchBoardItem[];
  total: number;
}> {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  return request(`/api/v1/schedules/dispatch-board?${params.toString()}`, accessToken);
}

export function getAvailableTechnicians(
  accessToken: string,
  date: string,
  startTime: string,
  endTime: string,
): Promise<{
  technicians: Array<{technician: BackendTechnician; available: boolean; reason?: string}>;
  total: number;
}> {
  const params = new URLSearchParams({date, start_time: startTime, end_time: endTime});
  return request(
    `/api/v1/schedules/available-technicians?${params.toString()}`,
    accessToken,
  );
}
