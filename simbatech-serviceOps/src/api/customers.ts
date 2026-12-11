import {Asset, Customer, ServiceLocation, ServiceRequest, WorkOrder} from '../types/domain';
import {BackendAsset, mapBackendAsset} from './assets';
import {BackendLocation, mapBackendLocation} from './locations';
import {BackendServiceRequest, mapBackendServiceRequest} from './serviceRequests';

export interface BackendCustomer extends Omit<Customer, 'orgId'> {
  company_id: string;
  primary_contact: string;
  head_office_address: string;
  contract_tier: string;
  created_at: string;
  updated_at: string;
  archived_at?: string;
}

export interface CustomerListResponse {
  customers: BackendCustomer[];
  total: number;
}

export type CreateCustomerInput = Omit<Customer, 'id' | 'orgId' | 'status'> & {
  company_id?: string;
};

export type UpdateCustomerInput = Partial<Omit<CreateCustomerInput, 'company_id'>> & {
  status?: Customer['status'];
};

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

export function createCustomer(accessToken: string, input: CreateCustomerInput): Promise<BackendCustomer> {
  const {primaryContact, headOfficeAddress, contractTier, ...customer} = input;
  return request('/api/v1/customers', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ...customer,
      primary_contact: primaryContact,
      head_office_address: headOfficeAddress,
      contract_tier: contractTier,
    }),
  });
}

export function listCustomers(
  accessToken: string,
  search = '',
  type = '',
  status = '',
): Promise<CustomerListResponse> {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (type) params.set('type', type);
  if (status) params.set('status', status);
  params.set('limit', '100');
  const query = params.toString();
  return request(`/api/v1/customers${query ? `?${query}` : ''}`, accessToken);
}

export function getCustomer(accessToken: string, id: string): Promise<BackendCustomer> {
  return request(`/api/v1/customers/${id}`, accessToken);
}

export function updateCustomer(
  accessToken: string,
  id: string,
  input: UpdateCustomerInput,
): Promise<BackendCustomer> {
  const {
    primaryContact,
    headOfficeAddress,
    contractTier,
    ...customer
  } = input;
  return request(`/api/v1/customers/${id}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({
      ...customer,
      ...(primaryContact !== undefined ? {primary_contact: primaryContact} : {}),
      ...(headOfficeAddress !== undefined ? {head_office_address: headOfficeAddress} : {}),
      ...(contractTier !== undefined ? {contract_tier: contractTier} : {}),
    }),
  });
}

export function archiveCustomer(accessToken: string, id: string): Promise<BackendCustomer> {
  return request(`/api/v1/customers/${id}`, accessToken, {method: 'DELETE'});
}

export function getCustomerLocations(accessToken: string, id: string): Promise<ServiceLocation[]> {
  return request<BackendLocation[]>(`/api/v1/customers/${id}/locations`, accessToken)
    .then((locations) => locations.map(mapBackendLocation));
}

export function getCustomerAssets(accessToken: string, id: string): Promise<Asset[]> {
  return request<BackendAsset[]>(`/api/v1/customers/${id}/assets`, accessToken)
    .then((assets) => assets.map(mapBackendAsset));
}

export function getCustomerServiceRequests(accessToken: string, id: string): Promise<ServiceRequest[]> {
  return request<BackendServiceRequest[]>(`/api/v1/customers/${id}/service-requests`, accessToken)
    .then((requests) => requests.map(mapBackendServiceRequest));
}

export function getCustomerWorkOrders(accessToken: string, id: string): Promise<WorkOrder[]> {
  return request(`/api/v1/customers/${id}/work-orders`, accessToken);
}
