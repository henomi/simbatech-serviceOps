import {Asset, ServiceLocation} from '../types/domain';

export interface BackendLocation extends Omit<ServiceLocation, 'orgId' | 'customerId'> {
  company_id: string;
  customer_id: string;
  contact_person: string;
  contact_phone: string;
  access_instructions: string;
  created_at: string;
  updated_at: string;
  archived_at?: string;
}

export interface LocationListResponse {
  locations: BackendLocation[];
  total: number;
}

export function mapBackendLocation(location: BackendLocation): ServiceLocation {
  return {
    id: location.id,
    orgId: location.company_id,
    customerId: location.customer_id,
    name: location.name,
    tag: location.tag,
    address: location.address,
    city: location.city,
    gps: location.gps,
    contactPerson: location.contact_person,
    contactPhone: location.contact_phone,
    accessInstructions: location.access_instructions,
  };
}

export type CreateLocationInput = Omit<ServiceLocation, 'id' | 'orgId'> & {
  company_id?: string;
};

export type UpdateLocationInput = Partial<Omit<CreateLocationInput, 'customerId' | 'company_id'>>;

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

export function createLocation(accessToken: string, input: CreateLocationInput): Promise<BackendLocation> {
  const {customerId, contactPerson, contactPhone, accessInstructions, company_id, ...location} = input;
  return request('/api/v1/locations', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ...location,
      customer_id: customerId,
      contact_person: contactPerson,
      contact_phone: contactPhone,
      access_instructions: accessInstructions,
      ...(company_id ? {company_id} : {}),
    }),
  });
}

export function listLocations(
  accessToken: string,
  filters: {search?: string; customerId?: string} = {},
): Promise<LocationListResponse> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.customerId) params.set('customer_id', filters.customerId);
  params.set('limit', '100');
  return request(`/api/v1/locations?${params.toString()}`, accessToken);
}

export function getLocation(accessToken: string, id: string): Promise<BackendLocation> {
  return request(`/api/v1/locations/${id}`, accessToken);
}

export function updateLocation(
  accessToken: string,
  id: string,
  input: UpdateLocationInput,
): Promise<BackendLocation> {
  const {contactPerson, contactPhone, accessInstructions, ...location} = input;
  return request(`/api/v1/locations/${id}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({
      ...location,
      ...(contactPerson !== undefined ? {contact_person: contactPerson} : {}),
      ...(contactPhone !== undefined ? {contact_phone: contactPhone} : {}),
      ...(accessInstructions !== undefined ? {access_instructions: accessInstructions} : {}),
    }),
  });
}

export function archiveLocation(accessToken: string, id: string): Promise<BackendLocation> {
  return request(`/api/v1/locations/${id}`, accessToken, {method: 'DELETE'});
}

export function getLocationAssets(accessToken: string, id: string): Promise<Asset[]> {
  return request(`/api/v1/locations/${id}/assets`, accessToken);
}
