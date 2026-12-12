import {BackendWorkOrder, BackendWorkOrderAttachment} from './workOrders';
import {PartUsedEntry} from '../types/domain';

async function request<T>(path: string, accessToken: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {...options, credentials: 'include', headers});
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = payload as {error?: {message?: string}};
    throw new Error(error.error?.message ?? `Request failed with HTTP ${response.status}`);
  }
  return payload as T;
}

function endpoint(workOrderId: string, action: string): string {
  return `/api/v1/field-operations/${encodeURIComponent(workOrderId)}/${action}`;
}

export function startFieldWork(accessToken: string, workOrderId: string): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'start'), accessToken, {method: 'POST'});
}

export function pauseFieldWork(accessToken: string, workOrderId: string): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'pause'), accessToken, {method: 'POST'});
}

export function resumeFieldWork(accessToken: string, workOrderId: string): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'resume'), accessToken, {method: 'POST'});
}

export function completeFieldWork(accessToken: string, workOrderId: string): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'complete'), accessToken, {method: 'POST'});
}

export function addFieldNote(accessToken: string, workOrderId: string, note: string): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'notes'), accessToken, {
    method: 'POST',
    body: JSON.stringify({note}),
  });
}

export function submitFieldChecklist(
  accessToken: string,
  workOrderId: string,
  items: Array<{id: string; label: string; checked: boolean}>,
): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'checklists'), accessToken, {
    method: 'POST',
    body: JSON.stringify({items}),
  });
}

export function uploadFieldPhoto(
  accessToken: string,
  workOrderId: string,
  photo: File,
): Promise<BackendWorkOrderAttachment> {
  const body = new FormData();
  body.append('file', photo);
  return request(endpoint(workOrderId, 'photos'), accessToken, {method: 'POST', body});
}

export function recordFieldPart(
  accessToken: string,
  workOrderId: string,
  part: Omit<PartUsedEntry, 'id'>,
): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'parts'), accessToken, {
    method: 'POST',
    body: JSON.stringify({
      sku: part.sku,
      name: part.name,
      quantity: part.quantity,
      unit_cost_etb: part.unitCostEtb,
    }),
  });
}

export function submitCustomerSignature(
  accessToken: string,
  workOrderId: string,
  input: {customerName: string; signature: string; acknowledged: boolean},
): Promise<BackendWorkOrder> {
  return request(endpoint(workOrderId, 'signatures'), accessToken, {
    method: 'POST',
    body: JSON.stringify({
      customer_name: input.customerName,
      signature: input.signature,
      acknowledged: input.acknowledged,
    }),
  });
}
