export interface BackendTenant {
  id: string;
  name: string;
  slug: string;
  domain: string;
  city: string;
  industry: string;
  plan: 'Starter' | 'Growth' | 'Enterprise';
  monthly_fee_etb: number;
  seats_used: number;
  seats_total: number;
  status: 'active' | 'pending' | 'suspended' | 'deactivated';
  billing_status: 'paid' | 'past_due' | 'trial';
  renewal_date?: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  branches: string[];
  created_at: string;
  updated_at: string;
}

export interface BackendTenantSettings {
  company_id: string;
  company_name: string;
  tax_id: string;
  primary_city: string;
  default_currency: 'ETB' | 'USD';
  timezone: string;
  working_hours_start: string;
  working_hours_end: string;
  auto_assign_by_skill: boolean;
  require_customer_sign_off: boolean;
  notify_on_sla_warning_minutes: number;
  two_factor_required: boolean;
  updated_at: string;
}

export interface TenantListResponse {
  tenants: BackendTenant[];
  total: number;
}

export interface CreateTenantInput {
  name: string;
  slug?: string;
  domain?: string;
  city?: string;
  industry?: string;
  plan?: 'Starter' | 'Growth' | 'Enterprise';
  monthly_fee_etb?: number;
  seats_total?: number;
  status?: 'active' | 'pending' | 'suspended' | 'deactivated';
  billing_status?: 'paid' | 'past_due' | 'trial';
  renewal_date?: string;
  owner_name?: string;
  owner_email?: string;
  owner_phone?: string;
  branches?: string[];
}

export type UpdateTenantInput = Partial<Omit<CreateTenantInput, 'status'>>;

async function request<T>(path: string, accessToken: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body) {
    headers.set('Content-Type', 'application/json');
  }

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

export function listTenants(accessToken: string, search = '', status = ''): Promise<TenantListResponse> {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  const query = params.toString();
  return request<TenantListResponse>(`/api/v1/tenants${query ? `?${query}` : ''}`, accessToken);
}

export function getTenant(accessToken: string, tenantId: string): Promise<BackendTenant> {
  return request<BackendTenant>(`/api/v1/tenants/${tenantId}`, accessToken);
}

export function createTenant(accessToken: string, input: CreateTenantInput): Promise<BackendTenant> {
  return request<BackendTenant>('/api/v1/tenants', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateTenant(
  accessToken: string,
  tenantId: string,
  input: UpdateTenantInput,
): Promise<BackendTenant> {
  return request<BackendTenant>(`/api/v1/tenants/${tenantId}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function getTenantSettings(accessToken: string, tenantId: string): Promise<BackendTenantSettings> {
  return request<BackendTenantSettings>(`/api/v1/tenants/${tenantId}/settings`, accessToken);
}

export function updateTenantStatus(
  accessToken: string,
  tenantId: string,
  status: 'active' | 'pending' | 'suspended' | 'deactivated',
): Promise<BackendTenant> {
  return request<BackendTenant>(`/api/v1/tenants/${tenantId}/status`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({status}),
  });
}

export function updateTenantSettings(
  accessToken: string,
  tenantId: string,
  settings: {
    company_name?: string;
    tax_id: string;
    primary_city: string;
    default_currency: 'ETB' | 'USD';
    timezone: string;
    working_hours_start: string;
    working_hours_end: string;
    auto_assign_by_skill: boolean;
    require_customer_sign_off: boolean;
    notify_on_sla_warning_minutes: number;
    two_factor_required: boolean;
  },
): Promise<BackendTenantSettings> {
  return request<BackendTenantSettings>(`/api/v1/tenants/${tenantId}/settings`, accessToken, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
