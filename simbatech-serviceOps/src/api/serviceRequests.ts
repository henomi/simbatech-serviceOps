import {
  ActivityEvent,
  PriorityLevel,
  ServiceRequest,
  ServiceRequestStatus,
  WorkOrderType,
} from '../types/domain';

export interface BackendServiceRequest {
  id: string;
  company_id: string;
  customer_id: string;
  location_id: string;
  asset_id?: string;
  title: string;
  description: string;
  category: string;
  priority: PriorityLevel;
  status: ServiceRequestStatus;
  source: ServiceRequest['source'];
  preferred_date: string;
  submitted_by: string;
  submitted_at: string;
  assigned_team_id?: string;
  linked_work_order_id?: string;
  rejection_reason?: string;
  timeline: BackendServiceRequestEvent[];
  created_at: string;
  updated_at: string;
  archived_at?: string;
}

interface BackendServiceRequestEvent {
  id: string;
  timestamp: string;
  actor_name: string;
  actor_role: string;
  action: string;
  note?: string;
  tone?: ActivityEvent['tone'];
}

export type CreateServiceRequestInput = Pick<
  ServiceRequest,
  'customerId' | 'locationId' | 'title' | 'description' | 'category' | 'priority' | 'preferredDate'
> & {
  assetId?: string;
  source?: ServiceRequest['source'];
  company_id?: string;
};

export type UpdateServiceRequestInput = Partial<
  Pick<ServiceRequest, 'title' | 'description' | 'category' | 'priority' | 'preferredDate'>
>;

export interface ConvertServiceRequestInput {
  workOrderType?: WorkOrderType;
  scheduledDate?: string;
  scheduledStart?: string;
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

export function mapBackendServiceRequestEvent(event: BackendServiceRequestEvent): ActivityEvent {
  return {
    id: event.id,
    timestamp: event.timestamp,
    actorName: event.actor_name,
    actorRole: event.actor_role,
    action: event.action,
    note: event.note,
    tone: event.tone,
  };
}

export function mapBackendServiceRequest(requestData: BackendServiceRequest): ServiceRequest {
  return {
    id: requestData.id,
    orgId: requestData.company_id,
    customerId: requestData.customer_id,
    locationId: requestData.location_id,
    assetId: requestData.asset_id || undefined,
    title: requestData.title,
    description: requestData.description,
    category: requestData.category,
    priority: requestData.priority,
    status: requestData.status,
    source: requestData.source,
    preferredDate: requestData.preferred_date,
    submittedBy: requestData.submitted_by,
    submittedAt: requestData.submitted_at,
    assignedTeamId: requestData.assigned_team_id || undefined,
    linkedWorkOrderId: requestData.linked_work_order_id || undefined,
    rejectionReason: requestData.rejection_reason || undefined,
    timeline: (requestData.timeline ?? []).map(mapBackendServiceRequestEvent),
  };
}

export function createServiceRequest(
  accessToken: string,
  input: CreateServiceRequestInput,
): Promise<BackendServiceRequest> {
  return request('/api/v1/service-requests', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      customer_id: input.customerId,
      location_id: input.locationId,
      ...(input.assetId ? {asset_id: input.assetId} : {}),
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority,
      preferred_date: input.preferredDate,
      ...(input.source ? {source: input.source} : {}),
      ...(input.company_id ? {company_id: input.company_id} : {}),
    }),
  });
}

export function listServiceRequests(
  accessToken: string,
  filters: {search?: string; status?: string; customerId?: string} = {},
): Promise<{service_requests: BackendServiceRequest[]; total: number}> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.status) params.set('status', filters.status);
  if (filters.customerId) params.set('customer_id', filters.customerId);
  params.set('limit', '100');
  return request(`/api/v1/service-requests?${params.toString()}`, accessToken);
}

export function getServiceRequest(accessToken: string, id: string): Promise<BackendServiceRequest> {
  return request(`/api/v1/service-requests/${id}`, accessToken);
}

export function updateServiceRequest(
  accessToken: string,
  id: string,
  input: UpdateServiceRequestInput,
): Promise<BackendServiceRequest> {
  return request(`/api/v1/service-requests/${id}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({
      ...(input.title !== undefined ? {title: input.title} : {}),
      ...(input.description !== undefined ? {description: input.description} : {}),
      ...(input.category !== undefined ? {category: input.category} : {}),
      ...(input.priority !== undefined ? {priority: input.priority} : {}),
      ...(input.preferredDate !== undefined ? {preferred_date: input.preferredDate} : {}),
    }),
  });
}

export function archiveServiceRequest(accessToken: string, id: string): Promise<BackendServiceRequest> {
  return request(`/api/v1/service-requests/${id}`, accessToken, {method: 'DELETE'});
}

export function updateServiceRequestStatus(
  accessToken: string,
  id: string,
  status: ServiceRequestStatus,
  note = '',
  assignedTeamId = '',
): Promise<BackendServiceRequest> {
  return request(`/api/v1/service-requests/${id}/status`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({
      status,
      ...(note ? {note} : {}),
      ...(assignedTeamId ? {assigned_team_id: assignedTeamId} : {}),
    }),
  });
}

export function approveServiceRequest(
  accessToken: string,
  id: string,
  assignedTeamId = '',
): Promise<BackendServiceRequest> {
  return request(`/api/v1/service-requests/${id}/approve`, accessToken, {
    method: 'POST',
    ...(assignedTeamId ? {body: JSON.stringify({assigned_team_id: assignedTeamId})} : {}),
  });
}

export function rejectServiceRequest(
  accessToken: string,
  id: string,
  reason: string,
): Promise<BackendServiceRequest> {
  return request(`/api/v1/service-requests/${id}/reject`, accessToken, {
    method: 'POST',
    body: JSON.stringify({reason}),
  });
}

export function convertServiceRequest(
  accessToken: string,
  id: string,
  input: ConvertServiceRequestInput,
): Promise<{
  service_request: BackendServiceRequest;
  work_order_id: string;
  work_order_type: WorkOrderType;
  scheduled_date: string;
  scheduled_start: string;
}> {
  return request(`/api/v1/service-requests/${id}/convert`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ...(input.workOrderType ? {work_order_type: input.workOrderType} : {}),
      ...(input.scheduledDate ? {scheduled_date: input.scheduledDate} : {}),
      ...(input.scheduledStart ? {scheduled_start: input.scheduledStart} : {}),
    }),
  });
}

export function getServiceRequestHistory(accessToken: string, id: string): Promise<BackendServiceRequestEvent[]> {
  return request(`/api/v1/service-requests/${id}/history`, accessToken);
}
