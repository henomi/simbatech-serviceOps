import {Asset, AssetMaintenanceRecord, ServiceRequest, WorkOrder, WorkOrderType} from '../types/domain';
import {BackendServiceRequest, mapBackendServiceRequest} from './serviceRequests';

export interface BackendAsset extends Omit<Asset, 'orgId' | 'customerId' | 'locationId' | 'serialNumber' | 'warrantyStatus' | 'installationDate' | 'commissioningDate' | 'warrantyExpiration' | 'maintenanceHistory'> {
  company_id: string;
  customer_id: string;
  location_id: string;
  serial_number: string;
  warranty_status: Asset['warrantyStatus'];
  installation_date: string;
  commissioning_date: string;
  warranty_expiration: string;
  created_at: string;
  updated_at: string;
  archived_at?: string;
}

export interface AssetListResponse {
  assets: BackendAsset[];
  total: number;
}

interface BackendAssetMaintenanceRecord {
  id: string;
  work_order_id: string;
  date: string;
  type: WorkOrderType;
  technician_name: string;
  reported_problem: string;
  work_performed: string;
  parts_used: string;
  result: AssetMaintenanceRecord['result'];
  cost_etb: number;
  next_due: string;
}

export type CreateAssetInput = Omit<Asset, 'id' | 'orgId' | 'documents' | 'maintenanceHistory'> & {
  company_id?: string;
};

export type UpdateAssetInput = Partial<Omit<CreateAssetInput, 'customerId' | 'company_id' | 'status'>>;

async function request<T>(path: string, accessToken: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = payload as {error?: {message?: string}};
    throw new Error(error.error?.message ?? `Request failed with HTTP ${response.status}`);
  }
  return payload as T;
}

export function mapBackendAsset(asset: BackendAsset): Asset {
  return {
    id: asset.id,
    orgId: asset.company_id,
    customerId: asset.customer_id,
    locationId: asset.location_id,
    name: asset.name,
    category: asset.category,
    manufacturer: asset.manufacturer,
    model: asset.model,
    serialNumber: asset.serial_number,
    status: asset.status,
    warrantyStatus: asset.warranty_status,
    installationDate: asset.installation_date,
    commissioningDate: asset.commissioning_date,
    warrantyExpiration: asset.warranty_expiration,
    documents: asset.documents ?? [],
    maintenanceHistory: [],
  };
}

function toBackendInput(input: Partial<CreateAssetInput>): Record<string, unknown> {
  const {
    customerId,
    locationId,
    serialNumber,
    warrantyStatus,
    installationDate,
    commissioningDate,
    warrantyExpiration,
    company_id,
    ...asset
  } = input;
  return {
    ...asset,
    ...(customerId !== undefined ? {customer_id: customerId} : {}),
    ...(locationId !== undefined ? {location_id: locationId} : {}),
    ...(serialNumber !== undefined ? {serial_number: serialNumber} : {}),
    ...(warrantyStatus !== undefined ? {warranty_status: warrantyStatus} : {}),
    ...(installationDate !== undefined ? {installation_date: installationDate} : {}),
    ...(commissioningDate !== undefined ? {commissioning_date: commissioningDate} : {}),
    ...(warrantyExpiration !== undefined ? {warranty_expiration: warrantyExpiration} : {}),
    ...(company_id !== undefined ? {company_id} : {}),
  };
}

export function createAsset(accessToken: string, input: CreateAssetInput): Promise<BackendAsset> {
  return request('/api/v1/assets', accessToken, {
    method: 'POST',
    body: JSON.stringify(toBackendInput(input)),
  });
}

export function listAssets(
  accessToken: string,
  filters: {search?: string; category?: string; status?: string; customerId?: string; locationId?: string} = {},
): Promise<AssetListResponse> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.category) params.set('category', filters.category);
  if (filters.status) params.set('status', filters.status);
  if (filters.customerId) params.set('customer_id', filters.customerId);
  if (filters.locationId) params.set('location_id', filters.locationId);
  params.set('limit', '100');
  return request(`/api/v1/assets?${params.toString()}`, accessToken);
}

export function getAsset(accessToken: string, id: string): Promise<BackendAsset> {
  return request(`/api/v1/assets/${id}`, accessToken);
}

export function updateAsset(accessToken: string, id: string, input: UpdateAssetInput): Promise<BackendAsset> {
  return request(`/api/v1/assets/${id}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(toBackendInput(input)),
  });
}

export function archiveAsset(accessToken: string, id: string): Promise<BackendAsset> {
  return request(`/api/v1/assets/${id}`, accessToken, {method: 'DELETE'});
}

export function updateAssetStatus(
  accessToken: string,
  id: string,
  status: Asset['status'],
): Promise<BackendAsset> {
  return request(`/api/v1/assets/${id}/status`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({status}),
  });
}

export function getAssetHistory(accessToken: string, id: string): Promise<AssetMaintenanceRecord[]> {
  return request<BackendAssetMaintenanceRecord[]>(`/api/v1/assets/${id}/history`, accessToken).then((records) =>
    records.map((record) => ({
      id: record.id,
      workOrderId: record.work_order_id,
      date: record.date,
      type: record.type,
      technicianName: record.technician_name,
      reportedProblem: record.reported_problem,
      workPerformed: record.work_performed,
      partsUsed: record.parts_used,
      result: record.result,
      costEtb: record.cost_etb,
      nextDue: record.next_due,
    })),
  );
}

export function getAssetWorkOrders(accessToken: string, id: string): Promise<WorkOrder[]> {
  return request(`/api/v1/assets/${id}/work-orders`, accessToken);
}

export function getAssetServiceRequests(accessToken: string, id: string): Promise<ServiceRequest[]> {
  return request<BackendServiceRequest[]>(`/api/v1/assets/${id}/service-requests`, accessToken)
    .then((requests) => requests.map(mapBackendServiceRequest));
}
