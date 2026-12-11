import {Technician} from '../types/domain';
import {BackendWorkOrder, mapBackendWorkOrder} from './workOrders';

export interface BackendTechnician {
  id: string;
  company_id: string;
  name: string;
  initials: string;
  team_id: string;
  team_name: string;
  phone: string;
  email: string;
  city: string;
  availability: Technician['availability'];
  skills: string[];
  certifications: string[];
  active_jobs_count: number;
  completed_month_count: number;
  first_time_fix_rate: number;
  avg_rating: number;
  utilization_pct: number;
  latitude?: number;
  longitude?: number;
  location_updated_at?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TechnicianListResponse {
  technicians: BackendTechnician[];
  total: number;
}

export interface CreateTechnicianInput {
  company_id?: string;
  user_id: string;
  team_id?: string;
  team_name?: string;
  phone?: string;
  city?: string;
  availability?: Technician['availability'];
  skills?: string[];
  certifications?: string[];
}

export type UpdateTechnicianInput = Partial<Pick<
  CreateTechnicianInput,
  'team_id' | 'team_name' | 'phone' | 'city' | 'availability' | 'skills' | 'certifications'
>> & {is_active?: boolean};

export interface BackendTechnicianAvailability {
  technician_id: string;
  status: Technician['availability'];
  available_from?: string;
  available_to?: string;
  updated_at: string;
}

export interface TechnicianPerformance {
  technician_id: string;
  active_jobs_count: number;
  completed_month_count: number;
  first_time_fix_rate: number;
  avg_rating: number;
  utilization_pct: number;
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

export function mapBackendTechnician(technician: BackendTechnician): Technician {
  return {
    id: technician.id,
    orgId: technician.company_id,
    name: technician.name,
    initials: technician.initials,
    teamId: technician.team_id,
    teamName: technician.team_name,
    phone: technician.phone,
    email: technician.email,
    city: technician.city,
    availability: technician.availability,
    skills: technician.skills ?? [],
    certifications: technician.certifications ?? [],
    activeJobsCount: technician.active_jobs_count,
    completedMonthCount: technician.completed_month_count,
    firstTimeFixRate: technician.first_time_fix_rate,
    avgRating: technician.avg_rating,
    utilizationPct: technician.utilization_pct,
  };
}

export function listTechnicians(accessToken: string, filters: {search?: string; teamId?: string; status?: string} = {}) {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.teamId) params.set('team_id', filters.teamId);
  if (filters.status) params.set('status', filters.status);
  params.set('limit', '100');
  return request<TechnicianListResponse>(`/api/v1/technicians?${params}`, accessToken);
}

export function createTechnician(accessToken: string, input: CreateTechnicianInput): Promise<BackendTechnician> {
  return request('/api/v1/technicians', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getTechnician(accessToken: string, id: string): Promise<BackendTechnician> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}`, accessToken);
}

export function updateTechnician(
  accessToken: string,
  id: string,
  input: UpdateTechnicianInput,
): Promise<BackendTechnician> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deactivateTechnician(accessToken: string, id: string): Promise<BackendTechnician> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}`, accessToken, {method: 'DELETE'});
}

export function getTechnicianWorkOrders(
  accessToken: string,
  id: string,
): Promise<{work_orders: BackendWorkOrder[]; total: number}> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}/work-orders`, accessToken);
}

export function getTechnicianAvailability(
  accessToken: string,
  id: string,
): Promise<BackendTechnicianAvailability> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}/availability`, accessToken);
}

export function updateTechnicianAvailability(
  accessToken: string,
  id: string,
  input: {status: Technician['availability']; available_from?: string; available_to?: string},
): Promise<BackendTechnicianAvailability> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}/availability`, accessToken, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function getTechnicianPerformance(accessToken: string, id: string): Promise<TechnicianPerformance> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}/performance`, accessToken);
}

export function updateTechnicianLocation(
  accessToken: string,
  id: string,
  input: {latitude: number; longitude: number},
): Promise<BackendTechnician> {
  return request(`/api/v1/technicians/${encodeURIComponent(id)}/location`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function mapTechnicianWorkOrders(response: {work_orders: BackendWorkOrder[]; total: number}) {
  return response.work_orders.map(mapBackendWorkOrder);
}
