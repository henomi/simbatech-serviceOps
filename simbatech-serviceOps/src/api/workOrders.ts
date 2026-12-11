import {
  ActivityEvent,
  ChecklistItem,
  PartUsedEntry,
  PriorityLevel,
  WorkLogEntry,
  WorkOrder,
  WorkOrderStatus,
  WorkOrderType,
} from '../types/domain';

export interface BackendWorkOrder {
  id: string;
  company_id: string;
  source_request_id?: string;
  title: string;
  description: string;
  type: WorkOrderType;
  category: string;
  customer_id: string;
  location_id: string;
  asset_id?: string;
  assigned_tech_id?: string;
  assigned_team_id?: string;
  priority: PriorityLevel;
  status: WorkOrderStatus;
  scheduled_date: string;
  scheduled_start: string;
  scheduled_end: string;
  estimated_duration_hours: number;
  sla_target_label: string;
  sla_risk: WorkOrder['slaRisk'];
  estimated_cost_etb: number;
  work_logs: WorkLogEntry[];
  checklist: ChecklistItem[];
  parts_used: PartUsedEntry[];
  timeline: ActivityEvent[];
  rejection_reason?: string;
}

export interface BackendWorkOrderAssignment {
  id: string;
  company_id: string;
  work_order_id: string;
  technician_id: string;
  assigned_by: string;
  assigned_at: string;
}

export interface BackendWorkOrderAttachment {
  id: string;
  company_id: string;
  work_order_id: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string;
  uploaded_at: string;
  content_base64?: string;
}

export interface CreateWorkOrderInput {
  title: string;
  description: string;
  type: WorkOrderType;
  category: string;
  customerId: string;
  locationId: string;
  assetId?: string;
  priority: PriorityLevel;
  scheduledDate: string;
  scheduledStart: string;
  estimatedDurationHours: number;
  assignedTechId?: string;
  assignedTeamId?: string;
  companyId?: string;
}

export type UpdateWorkOrderInput = Partial<{
  title: string;
  description: string;
  type: WorkOrderType;
  category: string;
  locationId: string;
  assetId: string | null;
  assignedTeamId: string;
  scheduledDate: string;
  scheduledStart: string;
  estimatedDurationHours: number;
  slaTargetLabel: string;
  slaRisk: WorkOrder['slaRisk'];
  estimatedCostEtb: number;
  workLogs: WorkLogEntry[];
  checklist: ChecklistItem[];
  partsUsed: PartUsedEntry[];
}>;

async function request<T>(path: string, accessToken: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {...options, credentials: 'include', headers});
  if (response.status === 204) return undefined as T;
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = payload as {error?: {message?: string}};
    throw new Error(error.error?.message ?? `Request failed with HTTP ${response.status}`);
  }
  return payload as T;
}

export function mapBackendWorkOrder(workOrder: BackendWorkOrder): WorkOrder {
  return {
    id: workOrder.id,
    orgId: workOrder.company_id,
    sourceRequestId: workOrder.source_request_id || undefined,
    title: workOrder.title,
    description: workOrder.description,
    type: workOrder.type,
    category: workOrder.category,
    customerId: workOrder.customer_id,
    locationId: workOrder.location_id,
    assetId: workOrder.asset_id || undefined,
    assignedTechId: workOrder.assigned_tech_id || undefined,
    assignedTeamId: workOrder.assigned_team_id || undefined,
    priority: workOrder.priority,
    status: workOrder.status,
    scheduledDate: workOrder.scheduled_date,
    scheduledStart: workOrder.scheduled_start,
    scheduledEnd: workOrder.scheduled_end,
    estimatedDurationHours: workOrder.estimated_duration_hours,
    slaTargetLabel: workOrder.sla_target_label,
    slaRisk: workOrder.sla_risk,
    estimatedCostEtb: workOrder.estimated_cost_etb,
    workLogs: workOrder.work_logs ?? [],
    checklist: workOrder.checklist ?? [],
    partsUsed: workOrder.parts_used ?? [],
    timeline: workOrder.timeline ?? [],
    rejectionReason: workOrder.rejection_reason || undefined,
  };
}

export function listWorkOrders(
  accessToken: string,
  filters: {search?: string; status?: string; priority?: string; type?: string; scheduledDate?: string; customerId?: string; assetId?: string} = {},
): Promise<{work_orders: BackendWorkOrder[]; total: number}> {
  const params = new URLSearchParams();
  Object.entries({
    search: filters.search,
    status: filters.status,
    priority: filters.priority,
    type: filters.type,
    scheduled_date: filters.scheduledDate,
    customer_id: filters.customerId,
    asset_id: filters.assetId,
  }).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  params.set('limit', '100');
  return request(`/api/v1/work-orders?${params.toString()}`, accessToken);
}

export function getWorkOrder(accessToken: string, id: string): Promise<BackendWorkOrder> {
  return request(`/api/v1/work-orders/${id}`, accessToken);
}

export function createWorkOrder(accessToken: string, input: CreateWorkOrderInput): Promise<BackendWorkOrder> {
  return request('/api/v1/work-orders', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ...(input.companyId ? {company_id: input.companyId} : {}),
      title: input.title,
      description: input.description,
      type: input.type,
      category: input.category,
      customer_id: input.customerId,
      location_id: input.locationId,
      ...(input.assetId ? {asset_id: input.assetId} : {}),
      priority: input.priority,
      scheduled_date: input.scheduledDate,
      scheduled_start: input.scheduledStart,
      estimated_duration_hours: input.estimatedDurationHours,
      ...(input.assignedTechId ? {assigned_tech_id: input.assignedTechId} : {}),
      ...(input.assignedTeamId ? {assigned_team_id: input.assignedTeamId} : {}),
    }),
  });
}

export function updateWorkOrder(
  accessToken: string,
  id: string,
  input: UpdateWorkOrderInput,
): Promise<BackendWorkOrder> {
  const fields: Record<keyof UpdateWorkOrderInput, string> = {
    title: 'title',
    description: 'description',
    type: 'type',
    category: 'category',
    locationId: 'location_id',
    assetId: 'asset_id',
    assignedTeamId: 'assigned_team_id',
    scheduledDate: 'scheduled_date',
    scheduledStart: 'scheduled_start',
    estimatedDurationHours: 'estimated_duration_hours',
    slaTargetLabel: 'sla_target_label',
    slaRisk: 'sla_risk',
    estimatedCostEtb: 'estimated_cost_etb',
    workLogs: 'work_logs',
    checklist: 'checklist',
    partsUsed: 'parts_used',
  };
  const body: Record<string, unknown> = {};
  (Object.keys(fields) as (keyof UpdateWorkOrderInput)[]).forEach((key) => {
    if (input[key] !== undefined) body[fields[key]] = input[key];
  });
  return request(`/api/v1/work-orders/${id}`, accessToken, {method: 'PATCH', body: JSON.stringify(body)});
}

export function archiveWorkOrder(accessToken: string, id: string): Promise<BackendWorkOrder> {
  return request(`/api/v1/work-orders/${id}`, accessToken, {method: 'DELETE'});
}

export function updateWorkOrderStatus(
  accessToken: string,
  id: string,
  status: WorkOrderStatus,
  rejectionReason?: string,
): Promise<BackendWorkOrder> {
  return request(`/api/v1/work-orders/${id}/status`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({status, ...(rejectionReason ? {rejection_reason: rejectionReason} : {})}),
  });
}

export function updateWorkOrderPriority(
  accessToken: string,
  id: string,
  priority: PriorityLevel,
): Promise<BackendWorkOrder> {
  return request(`/api/v1/work-orders/${id}/priority`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({priority}),
  });
}

export function addWorkOrderAssignment(
  accessToken: string,
  id: string,
  technicianId: string,
): Promise<BackendWorkOrderAssignment> {
  return request(`/api/v1/work-orders/${id}/assignments`, accessToken, {
    method: 'POST',
    body: JSON.stringify({technician_id: technicianId}),
  });
}

export function listWorkOrderAssignments(accessToken: string, id: string): Promise<BackendWorkOrderAssignment[]> {
  return request(`/api/v1/work-orders/${id}/assignments`, accessToken);
}

export function removeWorkOrderAssignment(
  accessToken: string,
  id: string,
  assignmentId: string,
): Promise<void> {
  return request(`/api/v1/work-orders/${id}/assignments/${assignmentId}`, accessToken, {method: 'DELETE'});
}

export function getWorkOrderHistory(accessToken: string, id: string): Promise<ActivityEvent[]> {
  return request(`/api/v1/work-orders/${id}/history`, accessToken);
}

export function addWorkOrderAttachment(
  accessToken: string,
  id: string,
  file: File,
): Promise<BackendWorkOrderAttachment> {
  const body = new FormData();
  body.append('file', file);
  return request(`/api/v1/work-orders/${id}/attachments`, accessToken, {method: 'POST', body});
}

export function listWorkOrderAttachments(
  accessToken: string,
  id: string,
): Promise<BackendWorkOrderAttachment[]> {
  return request(`/api/v1/work-orders/${id}/attachments`, accessToken);
}
