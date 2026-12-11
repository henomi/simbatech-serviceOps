import React, {createContext, useContext, useEffect, useState} from 'react';
import {
  AppNotification,
  Asset,
  AuditLogEntry,
  Customer,
  OrganizationTenant,
  OrgSettings,
  OrgStatus,
  PlatformIntegration,
  PreventiveMaintenancePlan,
  PriorityLevel,
  RoleKey,
  ServiceLocation,
  ServiceReport,
  ServiceRequest,
  ServiceRequestStatus,
  SlaPolicy,
  SlaRecord,
  Team,
  Technician,
  UserAccount,
  WorkOrder,
  WorkOrderStatus,
  WorkOrderType,
} from '../types/domain';
import {
  ROLE_METADATA,
  SEED_ASSETS,
  SEED_AUDIT_LOGS,
  SEED_CUSTOMERS,
  SEED_INTEGRATIONS,
  SEED_LOCATIONS,
  SEED_NOTIFICATIONS,
  SEED_ORG_SETTINGS,
  SEED_ORGANIZATIONS,
  SEED_PM_PLANS,
  SEED_SERVICE_REPORTS,
  SEED_SERVICE_REQUESTS,
  SEED_SLA_POLICIES,
  SEED_SLA_RECORDS,
  SEED_TEAMS,
  SEED_TECHNICIANS,
  SEED_USERS,
  SEED_WORK_ORDERS,
} from '../data/seedData';
import {useAuth} from './AuthContext';
import {
  BackendTenant,
  BackendTenantSettings,
  getTenant,
  getTenantSettings,
  listTenants,
  createTenant,
  updateTenant,
  updateTenantSettings,
  updateTenantStatus,
  CreateTenantInput,
  UpdateTenantInput,
} from '../api/tenants';
import {
  BackendUser,
  BackendUserRole,
  listUsers,
  createUser,
  updateUser as updateUserRequest,
  deactivateUser,
  updateUserRole as updateUserRoleRequest,
  updateUserStatus as updateUserStatusRequest,
  inviteUser as inviteUserRequest,
} from '../api/users';
import {
  BackendCustomer,
  CreateCustomerInput,
  UpdateCustomerInput,
  archiveCustomer as archiveCustomerRequest,
  createCustomer as createCustomerRequest,
  listCustomers,
  updateCustomer as updateCustomerRequest,
} from '../api/customers';
import {
  BackendLocation,
  createLocation as createLocationRequest,
  listLocations,
  mapBackendLocation,
} from '../api/locations';

export interface DispatchConflictCheck {
  hasConflict: boolean;
  warnings: string[];
}

interface AppDataContextValue {
  organizations: OrganizationTenant[];
  users: UserAccount[];
  customers: Customer[];
  locations: ServiceLocation[];
  assets: Asset[];
  technicians: Technician[];
  teams: Team[];
  serviceRequests: ServiceRequest[];
  workOrders: WorkOrder[];
  serviceReports: ServiceReport[];
  pmPlans: PreventiveMaintenancePlan[];
  slaPolicies: SlaPolicy[];
  slaRecords: SlaRecord[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  integrations: PlatformIntegration[];
  orgSettings: OrgSettings;

  // Actions
  createServiceRequest: (input: {
    customerId: string;
    locationId: string;
    assetId?: string;
    title: string;
    description: string;
    category: string;
    priority: PriorityLevel;
    preferredDate: string;
    source?: ServiceRequest['source'];
  }) => ServiceRequest;
  updateServiceRequestStatus: (
    requestId: string,
    status: ServiceRequestStatus,
    note?: string,
    assignedTeamId?: string,
  ) => void;
  convertRequestToWorkOrder: (
    requestId: string,
    options?: {type?: WorkOrderType; scheduledDate?: string; scheduledStart?: string},
  ) => WorkOrder | null;
  createWorkOrder: (input: {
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
  }) => WorkOrder;
  updateWorkOrderStatus: (woId: string, status: WorkOrderStatus, reason?: string) => void;
  checkDispatchConflicts: (
    woId: string,
    techId: string,
    scheduledDate: string,
    scheduledStart: string,
    durationHours: number,
  ) => DispatchConflictCheck;
  assignWorkOrder: (
    woId: string,
    techId: string,
    scheduledDate: string,
    scheduledStart: string,
    scheduledEnd: string,
  ) => void;
  addWorkLog: (woId: string, note: string) => void;
  toggleWorkOrderChecklist: (woId: string, checklistId: string) => void;
  addWorkOrderPart: (woId: string, part: {sku: string; name: string; quantity: number; unitCostEtb: number}) => void;
  submitServiceReport: (input: {
    workOrderId: string;
    diagnosis: string;
    workPerformed: string;
    recommendations: string;
    customerRepName: string;
    customerAcknowledged: boolean;
    laborHours: number;
  }) => ServiceReport | null;
  reviewServiceReport: (
    reportId: string,
    decision: 'Approved' | 'Corrections Requested' | 'Rejected',
    note: string,
  ) => void;
  acknowledgeReportAsCustomer: (reportId: string, rating: number, comment: string) => void;
  createCustomer: (input: Omit<Customer, 'id' | 'orgId' | 'status'>) => Promise<Customer>;
  updateCustomer: (customerId: string, input: UpdateCustomerInput) => Promise<Customer>;
  archiveCustomer: (customerId: string) => Promise<void>;
  createServiceLocation: (input: Omit<ServiceLocation, 'id' | 'orgId'>) => Promise<ServiceLocation>;
  createAsset: (input: Omit<Asset, 'id' | 'orgId' | 'documents' | 'maintenanceHistory'>) => Asset;
  createTeam: (input: Omit<Team, 'id' | 'orgId' | 'activeWorkOrders' | 'capacityPct'>) => Team;
  createPmPlan: (input: Omit<PreventiveMaintenancePlan, 'id' | 'orgId' | 'status'>) => PreventiveMaintenancePlan;
  togglePmPlanStatus: (planId: string) => void;
  createSlaPolicy: (input: Omit<SlaPolicy, 'id' | 'orgId' | 'active'>) => SlaPolicy;
  toggleSlaPolicy: (policyId: string) => void;
  inviteUser: (input: {fullName: string; email: string; phone: string; role: RoleKey}) => Promise<UserAccount>;
  updateUserStatus: (userId: string, status: UserAccount['status']) => Promise<void>;
  updateUserRole: (userId: string, role: RoleKey) => Promise<void>;
  createOrganization: (input: CreateTenantInput) => Promise<OrganizationTenant>;
  updateOrganization: (orgId: string, input: UpdateTenantInput) => Promise<OrganizationTenant>;
  updateOrganizationStatus: (orgId: string, status: OrgStatus, note?: string) => Promise<void>;
  registerNewOrganization: (input: {
    orgName: string;
    city: string;
    defaultCurrency: 'ETB' | 'USD';
    ownerName: string;
    phone: string;
    email: string;
  }) => {org: OrganizationTenant; user: UserAccount};
  updateOrgSettings: (next: OrgSettings) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  recordAuditEvent: (
    action: string,
    entityType: string,
    entityId: string,
    oldValue: string,
    newValue: string,
  ) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function nowFormatted(): string {
  return '04 Dec 2026, 15:15';
}

function addHoursToTime(startHHMM: string, hours: number): string {
  const [hStr, mStr] = startHHMM.split(':');
  const startMinutes = Number(hStr) * 60 + Number(mStr);
  const endMinutes = Math.min(23 * 60 + 59, Math.round(startMinutes + hours * 60));
  const eh = String(Math.floor(endMinutes / 60)).padStart(2, '0');
  const em = String(endMinutes % 60).padStart(2, '0');
  return `${eh}:${em}`;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function mapBackendTenant(tenant: BackendTenant): OrganizationTenant {
  const statusMap: Record<BackendTenant['status'], OrgStatus> = {
    active: 'Active',
    pending: 'Pending',
    suspended: 'Suspended',
    deactivated: 'Deactivated',
  };
  const billingMap: Record<BackendTenant['billing_status'], OrganizationTenant['billingStatus']> = {
    paid: 'Paid',
    past_due: 'Past Due',
    trial: 'Trial',
  };
  return {
    id: tenant.id,
    name: tenant.name,
    domain: tenant.domain,
    city: tenant.city,
    industry: tenant.industry,
    plan: tenant.plan,
    monthlyFeeEtb: tenant.monthly_fee_etb,
    seatsUsed: tenant.seats_used,
    seatsTotal: tenant.seats_total,
    status: statusMap[tenant.status],
    billingStatus: billingMap[tenant.billing_status],
    renewalDate: tenant.renewal_date ?? '',
    ownerName: tenant.owner_name,
    ownerEmail: tenant.owner_email,
    ownerPhone: tenant.owner_phone,
    branches: tenant.branches,
    createdAt: tenant.created_at,
  };
}

function mapBackendSettings(settings: BackendTenantSettings): OrgSettings {
  return {
    orgId: settings.company_id,
    companyName: settings.company_name,
    taxId: settings.tax_id,
    primaryCity: settings.primary_city,
    defaultCurrency: settings.default_currency,
    timezone: settings.timezone,
    workingHoursStart: settings.working_hours_start,
    workingHoursEnd: settings.working_hours_end,
    autoAssignBySkill: settings.auto_assign_by_skill,
    requireCustomerSignOff: settings.require_customer_sign_off,
    notifyOnSlaWarningMinutes: settings.notify_on_sla_warning_minutes,
    twoFactorRequired: settings.two_factor_required,
  };
}

function mapBackendUserRole(role: BackendUser['role']): RoleKey {
  switch (role) {
    case 'super_admin':
      return 'super_admin';
    case 'admin':
      return 'org_owner';
    case 'manager':
      return 'ops_manager';
    case 'technician':
      return 'technician';
    default:
      return 'supervisor';
  }
}

function mapFrontendRole(role: RoleKey): BackendUserRole {
  switch (role) {
    case 'org_owner':
      return 'admin';
    case 'ops_manager':
    case 'dispatcher':
      return 'manager';
    case 'technician':
      return 'technician';
    default:
      return 'member';
  }
}

function mapBackendUser(user: BackendUser): UserAccount {
  const fullName = `${user.first_name} ${user.last_name}`.trim();
  const firstInitial = user.first_name[0] ?? '';
  const lastInitial = user.last_name[0] ?? '';
  return {
    id: user.id,
    orgId: user.company_id,
    fullName,
    initials: `${firstInitial}${lastInitial}`.toUpperCase(),
    email: user.email,
    phone: '',
    role: mapBackendUserRole(user.role),
    status: user.is_active ? 'Active' : 'Invited',
    mfaEnabled: false,
    lastLogin: 'Just now',
  };
}

function mapBackendCustomer(customer: BackendCustomer): Customer {
  return {
    id: customer.id,
    orgId: customer.company_id,
    name: customer.name,
    type: customer.type,
    industry: customer.industry,
    primaryContact: customer.primary_contact,
    phone: customer.phone,
    email: customer.email,
    headOfficeAddress: customer.head_office_address,
    city: customer.city,
    contractTier: customer.contract_tier,
    status: customer.status,
    notes: customer.notes,
  };
}

function mapLocation(location: BackendLocation): ServiceLocation {
  return mapBackendLocation(location);
}

export const AppDataProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {currentUser, accessToken, currentCompany} = useAuth();

  const [organizations, setOrganizations] = useState<OrganizationTenant[]>(SEED_ORGANIZATIONS);
  const [users, setUsers] = useState<UserAccount[]>(SEED_USERS);
  const [customers, setCustomers] = useState<Customer[]>(SEED_CUSTOMERS);
  const [locations, setLocations] = useState<ServiceLocation[]>(SEED_LOCATIONS);
  const [assets, setAssets] = useState<Asset[]>(SEED_ASSETS);
  const [technicians, setTechnicians] = useState<Technician[]>(SEED_TECHNICIANS);
  const [teams, setTeams] = useState<Team[]>(SEED_TEAMS);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>(SEED_SERVICE_REQUESTS);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(SEED_WORK_ORDERS);
  const [serviceReports, setServiceReports] = useState<ServiceReport[]>(SEED_SERVICE_REPORTS);
  const [pmPlans, setPmPlans] = useState<PreventiveMaintenancePlan[]>(SEED_PM_PLANS);
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicy[]>(SEED_SLA_POLICIES);
  const [slaRecords] = useState<SlaRecord[]>(SEED_SLA_RECORDS);
  const [notifications, setNotifications] = useState<AppNotification[]>(SEED_NOTIFICATIONS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(SEED_AUDIT_LOGS);
  const [integrations] = useState<PlatformIntegration[]>(SEED_INTEGRATIONS);
  const [orgSettings, setOrgSettings] = useState<OrgSettings>(SEED_ORG_SETTINGS);

  useEffect(() => {
    if (!accessToken) return;

    let active = true;
    const loadTenants = async () => {
      try {
        if (currentUser?.role === 'super_admin') {
          const [tenantResponse, userResponse, customerResponse, locationResponse] = await Promise.all([
            listTenants(accessToken),
            listUsers(accessToken),
            listCustomers(accessToken),
            listLocations(accessToken),
          ]);
          if (active) {
            setOrganizations(tenantResponse.tenants.map(mapBackendTenant));
            setUsers(userResponse.users.map(mapBackendUser));
            setCustomers(customerResponse.customers.map(mapBackendCustomer));
            setLocations(locationResponse.locations.map(mapLocation));
          }
        } else if (currentCompany?.id) {
          const [tenant, settings, customerResponse, locationResponse] = await Promise.all([
            getTenant(accessToken, currentCompany.id),
            getTenantSettings(accessToken, currentCompany.id),
            listCustomers(accessToken),
            listLocations(accessToken),
          ]);
          if (active) {
            setOrganizations([mapBackendTenant(tenant)]);
            setOrgSettings(mapBackendSettings(settings));
            setCustomers(customerResponse.customers.map(mapBackendCustomer));
            setLocations(locationResponse.locations.map(mapLocation));
          }
          if (currentUser?.role === 'org_owner' || currentUser?.role === 'ops_manager') {
            try {
              const userResponse = await listUsers(accessToken);
              if (active) setUsers(userResponse.users.map(mapBackendUser));
            } catch (error) {
              console.error('Unable to load users:', error);
            }
          }
        }
      } catch (error) {
        console.error('Unable to load tenant data:', error);
      }
    };
    void loadTenants();
    return () => {
      active = false;
    };
  }, [accessToken, currentCompany?.id, currentUser?.role]);

  const actorName = currentUser?.fullName ?? 'System';
  const actorRole = currentUser ? ROLE_METADATA[currentUser.role].label : 'System';

  const recordAuditEvent = (
    action: string,
    entityType: string,
    entityId: string,
    oldValue: string,
    newValue: string,
  ) => {
    const entry: AuditLogEntry = {
      id: `AUD-${Math.floor(9020 + Math.random() * 900)}`,
      orgId: currentUser?.orgId ?? 'ORG-2026-001',
      timestamp: nowFormatted(),
      userName: actorName,
      userRole: actorRole,
      action,
      entityType,
      entityId,
      ipAddress: '196.188.14.92',
      oldValue,
      newValue,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const pushNotification = (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
    setNotifications((prev) => [
      {
        ...notif,
        id: `NTF-${Date.now()}`,
        timestamp: nowFormatted(),
        read: false,
      },
      ...prev,
    ]);
  };

  const createServiceRequest: AppDataContextValue['createServiceRequest'] = (input) => {
    const id = `SR-2026-${8842 + serviceRequests.length}`;
    const newReq: ServiceRequest = {
      id,
      orgId: 'ORG-2026-001',
      customerId: input.customerId,
      locationId: input.locationId,
      assetId: input.assetId || undefined,
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority,
      status: 'New',
      source: input.source ?? 'Dispatcher Intake',
      preferredDate: input.preferredDate || '06 Dec 2026',
      submittedBy: actorName,
      submittedAt: nowFormatted(),
      timeline: [
        {
          id: `EV-${Date.now()}`,
          timestamp: nowFormatted(),
          actorName,
          actorRole,
          action: `Submitted ${input.priority} Service Request`,
          tone: input.priority === 'Critical' ? 'danger' : 'info',
        },
      ],
    };
    setServiceRequests((prev) => [newReq, ...prev]);
    recordAuditEvent('CREATE_SERVICE_REQUEST', 'ServiceRequest', id, '—', `${input.priority} · ${input.title}`);
    pushNotification({
      orgId: 'ORG-2026-001',
      title: `New Service Request ${id}`,
      message: input.title,
      category: 'Customer Request',
      severity: input.priority === 'Critical' ? 'danger' : 'info',
      targetRoute: `/service-requests/${id}`,
      roleScope: ['org_owner', 'ops_manager', 'dispatcher'],
    });
    return newReq;
  };

  const updateServiceRequestStatus: AppDataContextValue['updateServiceRequestStatus'] = (
    requestId,
    status,
    note,
    assignedTeamId,
  ) => {
    const existing = serviceRequests.find((sr) => sr.id === requestId);
    if (!existing) return;
    setServiceRequests((prev) =>
      prev.map((sr) =>
        sr.id === requestId
          ? {
              ...sr,
              status,
              assignedTeamId: assignedTeamId ?? sr.assignedTeamId,
              rejectionReason: status === 'Rejected' ? note : sr.rejectionReason,
              timeline: [
                ...sr.timeline,
                {
                  id: `EV-${Date.now()}`,
                  timestamp: nowFormatted(),
                  actorName,
                  actorRole,
                  action: `Changed status to ${status}`,
                  note,
                  tone: status === 'Rejected' ? 'danger' : status === 'Accepted' ? 'success' : 'info',
                },
              ],
            }
          : sr,
      ),
    );
    recordAuditEvent('UPDATE_SERVICE_REQUEST', 'ServiceRequest', requestId, existing.status, status);
  };

  const convertRequestToWorkOrder: AppDataContextValue['convertRequestToWorkOrder'] = (requestId, options) => {
    const sr = serviceRequests.find((r) => r.id === requestId);
    if (!sr) return null;
    if (sr.linkedWorkOrderId) {
      return workOrders.find((w) => w.id === sr.linkedWorkOrderId) ?? null;
    }

    const woId = `WO-2026-${426 + workOrders.length}`;
    const start = options?.scheduledStart ?? '10:00';
    const newWo: WorkOrder = {
      id: woId,
      orgId: sr.orgId,
      sourceRequestId: sr.id,
      title: sr.title,
      description: sr.description,
      type: options?.type ?? (sr.priority === 'Critical' ? 'Emergency' : 'Corrective'),
      category: sr.category,
      customerId: sr.customerId,
      locationId: sr.locationId,
      assetId: sr.assetId,
      assignedTeamId: sr.assignedTeamId,
      priority: sr.priority,
      status: 'Open',
      scheduledDate: options?.scheduledDate ?? '2026-12-05',
      scheduledStart: start,
      scheduledEnd: addHoursToTime(start, 2),
      estimatedDurationHours: 2,
      slaTargetLabel: sr.priority === 'Critical' ? '15m Response' : '4h Response',
      slaRisk: 'On Track',
      estimatedCostEtb: 12000,
      workLogs: [],
      checklist: [
        {id: `CHK-${Date.now()}-1`, label: 'Safety lockout / tagout verified', checked: false},
        {id: `CHK-${Date.now()}-2`, label: 'Functional load test passed', checked: false},
      ],
      partsUsed: [],
      timeline: [
        {
          id: `EV-WO-${Date.now()}`,
          timestamp: nowFormatted(),
          actorName,
          actorRole,
          action: `Converted from Service Request ${sr.id}`,
          tone: 'success',
        },
      ],
    };

    setWorkOrders((prev) => [newWo, ...prev]);
    setServiceRequests((prev) =>
      prev.map((item) =>
        item.id === sr.id
          ? {
              ...item,
              status: 'Converted to WO',
              linkedWorkOrderId: woId,
              timeline: [
                ...item.timeline,
                {
                  id: `EV-SR-${Date.now()}`,
                  timestamp: nowFormatted(),
                  actorName,
                  actorRole,
                  action: `Converted to Work Order ${woId}`,
                  tone: 'success',
                },
              ],
            }
          : item,
      ),
    );
    recordAuditEvent('CONVERT_SR_TO_WO', 'ServiceRequest', sr.id, sr.status, `Converted -> ${woId}`);
    return newWo;
  };

  const createWorkOrder: AppDataContextValue['createWorkOrder'] = (input) => {
    const id = `WO-2026-${426 + workOrders.length}`;
    const tech = technicians.find((t) => t.id === input.assignedTechId);
    const status: WorkOrderStatus = tech ? 'Assigned' : 'Open';
    const newWo: WorkOrder = {
      id,
      orgId: 'ORG-2026-001',
      title: input.title,
      description: input.description,
      type: input.type,
      category: input.category,
      customerId: input.customerId,
      locationId: input.locationId,
      assetId: input.assetId || undefined,
      assignedTechId: input.assignedTechId || undefined,
      assignedTeamId: tech?.teamId,
      priority: input.priority,
      status,
      scheduledDate: input.scheduledDate,
      scheduledStart: input.scheduledStart,
      scheduledEnd: addHoursToTime(input.scheduledStart, input.estimatedDurationHours),
      estimatedDurationHours: input.estimatedDurationHours,
      slaTargetLabel: input.priority === 'Critical' ? '15m Response' : '4h Response',
      slaRisk: 'On Track',
      estimatedCostEtb: 9500,
      workLogs: [],
      checklist: [{id: `CHK-${Date.now()}`, label: 'Site safety & functional verification', checked: false}],
      partsUsed: [],
      timeline: [
        {
          id: `TL-${Date.now()}`,
          timestamp: nowFormatted(),
          actorName,
          actorRole,
          action: tech ? `Created and assigned to ${tech.name}` : 'Created Work Order (Open)',
          tone: 'info',
        },
      ],
    };
    setWorkOrders((prev) => [newWo, ...prev]);
    recordAuditEvent('CREATE_WORK_ORDER', 'WorkOrder', id, '—', status);
    return newWo;
  };

  const updateWorkOrderStatus: AppDataContextValue['updateWorkOrderStatus'] = (woId, status, reason) => {
    const existing = workOrders.find((w) => w.id === woId);
    if (!existing) return;
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === woId
          ? {
              ...w,
              status,
              rejectionReason: reason ?? w.rejectionReason,
              timeline: [
                ...w.timeline,
                {
                  id: `TL-${Date.now()}`,
                  timestamp: nowFormatted(),
                  actorName,
                  actorRole,
                  action: `Transitioned to ${status}`,
                  note: reason,
                  tone:
                    status === 'Cancelled' || status === 'On Hold'
                      ? 'warning'
                      : status === 'Approved' || status === 'Closed' || status === 'Accepted'
                        ? 'success'
                        : 'info',
                },
              ],
            }
          : w,
      ),
    );
    recordAuditEvent('WORK_ORDER_STATUS_UPDATE', 'WorkOrder', woId, existing.status, status);
  };

  const checkDispatchConflicts: AppDataContextValue['checkDispatchConflicts'] = (
    woId,
    techId,
    scheduledDate,
    scheduledStart,
    durationHours,
  ) => {
    const warnings: string[] = [];
    const tech = technicians.find((t) => t.id === techId);
    const wo = workOrders.find((w) => w.id === woId);
    if (!tech || !wo) return {hasConflict: false, warnings};

    if (tech.availability === 'Off Duty' || tech.availability === 'On Leave') {
      warnings.push(`${tech.name} is currently marked "${tech.availability}".`);
    }

    const reqStart = toMinutes(scheduledStart);
    const reqEnd = reqStart + Math.round(durationHours * 60);
    if (reqEnd > toMinutes(orgSettings.workingHoursEnd)) {
      warnings.push(
        `Scheduled finish (${addHoursToTime(scheduledStart, durationHours)}) extends past working hours (${orgSettings.workingHoursEnd} EAT).`,
      );
    }

    const overlaps = workOrders.filter(
      (other) =>
        other.id !== woId &&
        other.assignedTechId === techId &&
        other.scheduledDate === scheduledDate &&
        other.status !== 'Cancelled' &&
        other.status !== 'Closed' &&
        toMinutes(other.scheduledStart) < reqEnd &&
        reqStart < toMinutes(other.scheduledEnd),
    );
    for (const ov of overlaps) {
      warnings.push(
        `Overlaps with ${ov.id} (${ov.scheduledStart}–${ov.scheduledEnd}) already assigned to ${tech.name}.`,
      );
    }

    const hasSkillMatch = tech.skills.some(
      (s) =>
        s.toLowerCase().includes(wo.category.toLowerCase()) ||
        wo.category.toLowerCase().includes(s.toLowerCase().split(' ')[0]),
    );
    if (!hasSkillMatch) {
      warnings.push(`Skill mismatch: ${tech.name} lacks primary "${wo.category}" certification.`);
    }

    return {hasConflict: warnings.length > 0, warnings};
  };

  const assignWorkOrder: AppDataContextValue['assignWorkOrder'] = (
    woId,
    techId,
    scheduledDate,
    scheduledStart,
    scheduledEnd,
  ) => {
    const tech = technicians.find((t) => t.id === techId);
    const existing = workOrders.find((w) => w.id === woId);
    if (!tech || !existing) return;
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === woId
          ? {
              ...w,
              assignedTechId: techId,
              assignedTeamId: tech.teamId,
              scheduledDate,
              scheduledStart,
              scheduledEnd,
              status: 'Assigned',
              timeline: [
                ...w.timeline,
                {
                  id: `TL-${Date.now()}`,
                  timestamp: nowFormatted(),
                  actorName,
                  actorRole,
                  action: `Assigned to ${tech.name} (${scheduledDate} ${scheduledStart}–${scheduledEnd})`,
                  tone: 'info',
                },
              ],
            }
          : w,
      ),
    );
    setTechnicians((prev) =>
      prev.map((t) => (t.id === techId ? {...t, activeJobsCount: t.activeJobsCount + 1} : t)),
    );
    recordAuditEvent(
      'DISPATCH_ASSIGN_WO',
      'WorkOrder',
      woId,
      existing.assignedTechId ?? 'Unassigned',
      `${tech.name} (${scheduledDate} ${scheduledStart})`,
    );
    pushNotification({
      orgId: 'ORG-2026-001',
      title: `Work Order ${woId} Assigned`,
      message: `${existing.title} scheduled for ${scheduledDate} at ${scheduledStart}.`,
      category: 'Assignment',
      severity: 'info',
      targetRoute: `/technician/work-orders/${woId}`,
      roleScope: ['technician'],
    });
  };

  const addWorkLog: AppDataContextValue['addWorkLog'] = (woId, note) => {
    if (!note.trim()) return;
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === woId
          ? {
              ...w,
              workLogs: [
                ...w.workLogs,
                {
                  id: `WL-${Date.now()}`,
                  timestamp: new Date().toTimeString().slice(0, 5),
                  note: note.trim(),
                  author: actorName,
                },
              ],
            }
          : w,
      ),
    );
  };

  const toggleWorkOrderChecklist: AppDataContextValue['toggleWorkOrderChecklist'] = (woId, checklistId) => {
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === woId
          ? {
              ...w,
              checklist: w.checklist.map((item) =>
                item.id === checklistId ? {...item, checked: !item.checked} : item,
              ),
            }
          : w,
      ),
    );
  };

  const addWorkOrderPart: AppDataContextValue['addWorkOrderPart'] = (woId, part) => {
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === woId
          ? {
              ...w,
              partsUsed: [...w.partsUsed, {id: `PU-${Date.now()}`, ...part}],
            }
          : w,
      ),
    );
  };

  const submitServiceReport: AppDataContextValue['submitServiceReport'] = (input) => {
    const wo = workOrders.find((w) => w.id === input.workOrderId);
    if (!wo) return null;

    const partsCost = wo.partsUsed.reduce((sum, p) => sum + p.quantity * p.unitCostEtb, 0);
    const totalCostEtb = partsCost + Math.round(input.laborHours * 1800);
    const reportId = `SRPT-2026-0${189 + serviceReports.length}`;

    const newReport: ServiceReport = {
      id: reportId,
      orgId: wo.orgId,
      workOrderId: wo.id,
      customerId: wo.customerId,
      assetId: wo.assetId,
      technicianId: wo.assignedTechId ?? 'TECH-01',
      submittedAt: nowFormatted(),
      status: 'Pending Review',
      diagnosis: input.diagnosis,
      workPerformed: input.workPerformed,
      recommendations: input.recommendations,
      checklistResults: wo.checklist,
      partsUsed: wo.partsUsed,
      laborHours: input.laborHours,
      totalCostEtb,
      photosCount: 2,
      customerRepName: input.customerRepName,
      customerAcknowledged: input.customerAcknowledged,
    };

    setServiceReports((prev) => [newReport, ...prev]);
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === wo.id
          ? {
              ...w,
              status: 'Under Review',
              timeline: [
                ...w.timeline,
                {
                  id: `TL-${Date.now()}`,
                  timestamp: nowFormatted(),
                  actorName,
                  actorRole,
                  action: `Submitted Field Service Report ${reportId}`,
                  tone: 'info',
                },
              ],
            }
          : w,
      ),
    );
    recordAuditEvent('SUBMIT_SERVICE_REPORT', 'ServiceReport', reportId, 'Draft', 'Pending Review');
    pushNotification({
      orgId: wo.orgId,
      title: `Service Report ${reportId} Pending Review`,
      message: `${actorName} submitted completion report for ${wo.id}.`,
      category: 'Approval',
      severity: 'warning',
      targetRoute: `/service-reports/${reportId}`,
      roleScope: ['org_owner', 'ops_manager', 'supervisor'],
    });
    return newReport;
  };

  const reviewServiceReport: AppDataContextValue['reviewServiceReport'] = (reportId, decision, note) => {
    const rpt = serviceReports.find((r) => r.id === reportId);
    if (!rpt) return;

    setServiceReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: decision,
              supervisorReviewer: actorName,
              supervisorDecisionNote: note,
              reviewedAt: nowFormatted(),
            }
          : r,
      ),
    );

    const nextWoStatus: WorkOrderStatus =
      decision === 'Approved' ? 'Approved' : decision === 'Corrections Requested' ? 'In Progress' : 'On Hold';
    setWorkOrders((prev) =>
      prev.map((w) =>
        w.id === rpt.workOrderId
          ? {
              ...w,
              status: nextWoStatus,
              timeline: [
                ...w.timeline,
                {
                  id: `TL-${Date.now()}`,
                  timestamp: nowFormatted(),
                  actorName,
                  actorRole,
                  action: `Supervisor ${decision} report ${reportId}`,
                  note,
                  tone: decision === 'Approved' ? 'success' : 'warning',
                },
              ],
            }
          : w,
      ),
    );
    recordAuditEvent('REVIEW_SERVICE_REPORT', 'ServiceReport', reportId, rpt.status, decision);
  };

  const acknowledgeReportAsCustomer: AppDataContextValue['acknowledgeReportAsCustomer'] = (
    reportId,
    rating,
    comment,
  ) => {
    setServiceReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              customerAcknowledged: true,
              customerFeedbackRating: rating,
              customerFeedbackComment: comment,
            }
          : r,
      ),
    );
    recordAuditEvent('CUSTOMER_ACKNOWLEDGE_REPORT', 'ServiceReport', reportId, 'Pending Sign-off', `Rated ${rating}/5`);
  };

  const createCustomer: AppDataContextValue['createCustomer'] = async (input) => {
    let newCust: Customer;
    if (accessToken) {
      const created = await createCustomerRequest(accessToken, {
        ...input,
        company_id: currentCompany?.id,
      });
      newCust = mapBackendCustomer(created);
    } else {
      const id = `CUST-2026-0${135 + customers.length}`;
      newCust = {id, orgId: currentUser?.orgId ?? 'ORG-2026-001', status: 'Active', ...input};
    }
    setCustomers((prev) => [newCust, ...prev]);
    recordAuditEvent('CREATE_CUSTOMER', 'Customer', newCust.id, '—', input.name);
    return newCust;
  };

  const updateCustomer: AppDataContextValue['updateCustomer'] = async (customerId, input) => {
    const existing = customers.find((customer) => customer.id === customerId);
    if (!existing) throw new Error('Customer not found.');
    let updated: Customer;
    if (accessToken) {
      updated = mapBackendCustomer(await updateCustomerRequest(accessToken, customerId, input));
    } else {
      updated = {...existing, ...input};
    }
    setCustomers((prev) => prev.map((customer) => (customer.id === customerId ? updated : customer)));
    recordAuditEvent('UPDATE_CUSTOMER', 'Customer', customerId, existing.name, updated.name);
    return updated;
  };

  const archiveCustomer: AppDataContextValue['archiveCustomer'] = async (customerId) => {
    const existing = customers.find((customer) => customer.id === customerId);
    if (!existing) throw new Error('Customer not found.');
    if (accessToken) await archiveCustomerRequest(accessToken, customerId);
    setCustomers((prev) => prev.filter((customer) => customer.id !== customerId));
    recordAuditEvent('ARCHIVE_CUSTOMER', 'Customer', customerId, existing.status, 'Archived');
  };

  const createServiceLocation: AppDataContextValue['createServiceLocation'] = async (input) => {
    const customer = customers.find((item) => item.id === input.customerId);
    const loc: ServiceLocation = accessToken
      ? mapBackendLocation(
          await createLocationRequest(accessToken, {
            ...input,
            ...(customer ? {company_id: customer.orgId} : {}),
          }),
        )
      : {id: `LOC-${10 + locations.length}`, orgId: 'ORG-2026-001', ...input};
    setLocations((prev) => [...prev, loc]);
    recordAuditEvent('ADD_SERVICE_LOCATION', 'ServiceLocation', loc.id, '—', input.name);
    return loc;
  };

  const createAsset: AppDataContextValue['createAsset'] = (input) => {
    const id = `AST-2026-0${308 + assets.length}`;
    const asset: Asset = {
      id,
      orgId: 'ORG-2026-001',
      documents: [],
      maintenanceHistory: [],
      ...input,
    };
    setAssets((prev) => [asset, ...prev]);
    recordAuditEvent('CREATE_ASSET', 'Asset', id, '—', input.name);
    return asset;
  };

  const createTeam: AppDataContextValue['createTeam'] = (input) => {
    const id = `TEAM-0${teams.length + 1}`;
    const team: Team = {
      id,
      orgId: 'ORG-2026-001',
      activeWorkOrders: 0,
      capacityPct: 35,
      ...input,
    };
    setTeams((prev) => [...prev, team]);
    recordAuditEvent('CREATE_TEAM', 'Team', id, '—', input.name);
    return team;
  };

  const createPmPlan: AppDataContextValue['createPmPlan'] = (input) => {
    const id = `PM-2026-0${pmPlans.length + 5}`;
    const plan: PreventiveMaintenancePlan = {id, orgId: 'ORG-2026-001', status: 'Active', ...input};
    setPmPlans((prev) => [plan, ...prev]);
    recordAuditEvent('CREATE_PM_PLAN', 'PreventiveMaintenancePlan', id, '—', input.name);
    return plan;
  };

  const togglePmPlanStatus: AppDataContextValue['togglePmPlanStatus'] = (planId) => {
    setPmPlans((prev) =>
      prev.map((p) => (p.id === planId ? {...p, status: p.status === 'Active' ? 'Paused' : 'Active'} : p)),
    );
  };

  const createSlaPolicy: AppDataContextValue['createSlaPolicy'] = (input) => {
    const id = `SLA-POL-0${slaPolicies.length + 1}`;
    const policy: SlaPolicy = {id, orgId: 'ORG-2026-001', active: true, ...input};
    setSlaPolicies((prev) => [...prev, policy]);
    recordAuditEvent('CREATE_SLA_POLICY', 'SlaPolicy', id, '—', input.name);
    return policy;
  };

  const toggleSlaPolicy: AppDataContextValue['toggleSlaPolicy'] = (policyId) => {
    setSlaPolicies((prev) => prev.map((p) => (p.id === policyId ? {...p, active: !p.active} : p)));
  };

  const inviteUser: AppDataContextValue['inviteUser'] = async (input) => {
    if (!accessToken) throw new Error('A backend-authenticated session is required.');
    const parts = input.fullName.trim().split(/\s+/);
    const created = await createUser(accessToken, {
      company_id: currentCompany?.id,
      first_name: parts[0] ?? '',
      last_name: parts.slice(1).join(' ') || parts[0] || '',
      email: input.email,
      password: `Invite-${crypto.randomUUID()}`,
      role: mapFrontendRole(input.role),
      is_active: false,
    });
    const user = mapBackendUser(created);
    setUsers((prev) => [user, ...prev]);
    recordAuditEvent('INVITE_USER', 'UserAccount', user.id, '—', `${input.email} (${input.role})`);
    return user;
  };

  const updateUserStatus: AppDataContextValue['updateUserStatus'] = async (userId, status) => {
    if (!accessToken) throw new Error('A backend-authenticated session is required.');
    const existing = users.find((u) => u.id === userId);
    const updated = await updateUserStatusRequest(accessToken, userId, status === 'Active');
    const mapped = mapBackendUser(updated);
    setUsers((prev) => prev.map((u) => (u.id === userId ? mapped : u)));
    if (existing) {
      recordAuditEvent('UPDATE_USER_STATUS', 'UserAccount', userId, existing.status, status);
    }
  };

  const updateUserRole: AppDataContextValue['updateUserRole'] = async (userId, role) => {
    if (!accessToken) throw new Error('A backend-authenticated session is required.');
    const existing = users.find((u) => u.id === userId);
    const updated = await updateUserRoleRequest(accessToken, userId, mapFrontendRole(role));
    const mapped = mapBackendUser(updated);
    setUsers((prev) => prev.map((u) => (u.id === userId ? mapped : u)));
    if (existing) {
      recordAuditEvent('UPDATE_USER_ROLE', 'UserAccount', userId, existing.role, role);
    }
  };

  const createOrganization: AppDataContextValue['createOrganization'] = async (input) => {
    if (!accessToken) throw new Error('A backend-authenticated session is required.');
    const created = await createTenant(accessToken, input);
    const mapped = mapBackendTenant(created);
    setOrganizations((prev) => [mapped, ...prev]);
    recordAuditEvent('CREATE_ORGANIZATION', 'Organization', mapped.id, '—', mapped.name);
    return mapped;
  };

  const updateOrganization: AppDataContextValue['updateOrganization'] = async (orgId, input) => {
    if (!accessToken) throw new Error('A backend-authenticated session is required.');
    const updated = await updateTenant(accessToken, orgId, input);
    const mapped = mapBackendTenant(updated);
    setOrganizations((prev) => prev.map((org) => (org.id === orgId ? mapped : org)));
    recordAuditEvent('UPDATE_ORGANIZATION', 'Organization', orgId, 'Updated', mapped.name);
    return mapped;
  };

  const updateOrganizationStatus: AppDataContextValue['updateOrganizationStatus'] = async (orgId, status, note) => {
    if (!accessToken) {
      const existing = organizations.find((o) => o.id === orgId);
      setOrganizations((prev) =>
        prev.map((o) =>
          o.id === orgId
            ? {...o, status, billingStatus: status === 'Active' ? 'Paid' : o.billingStatus}
            : o,
        ),
      );
      if (existing) {
        recordAuditEvent(
          `${status.toUpperCase()}_ORGANIZATION`,
          'Organization',
          orgId,
          existing.status,
          note ? `${status} (${note})` : status,
        );
      }
      return;
    }

    const statusMap: Record<OrgStatus, 'active' | 'pending' | 'suspended' | 'deactivated'> = {
      Active: 'active',
      Pending: 'pending',
      Suspended: 'suspended',
      Deactivated: 'deactivated',
    };
    const updated = await updateTenantStatus(accessToken, orgId, statusMap[status]);
    const mapped = mapBackendTenant(updated);
    const existing = organizations.find((o) => o.id === orgId);
    setOrganizations((prev) => prev.map((o) => (o.id === orgId ? mapped : o)));
    if (existing) {
      recordAuditEvent(
        `${status.toUpperCase()}_ORGANIZATION`,
        'Organization',
        orgId,
        existing.status,
        note ? `${status} (${note})` : status,
      );
    }
  };

  const registerNewOrganization: AppDataContextValue['registerNewOrganization'] = (input) => {
    const orgId = `ORG-2026-0${25 + organizations.length}`;
    const org: OrganizationTenant = {
      id: orgId,
      name: input.orgName,
      domain: `${input.orgName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}.serviceops.et`,
      city: input.city,
      industry: 'Field Services',
      plan: 'Enterprise',
      monthlyFeeEtb: 85000,
      seatsUsed: 1,
      seatsTotal: 50,
      status: 'Active',
      billingStatus: 'Trial',
      renewalDate: '18 Dec 2026',
      ownerName: input.ownerName,
      ownerEmail: input.email,
      ownerPhone: input.phone,
      branches: [`${input.city} HQ`],
      createdAt: '04 Dec 2026',
    };
    const parts = input.ownerName.trim().split(/\s+/);
    const initials = ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'OW';
    const user: UserAccount = {
      id: `USR-${100 + users.length}`,
      orgId,
      fullName: input.ownerName,
      initials,
      email: input.email,
      phone: input.phone,
      role: 'org_owner',
      status: 'Active',
      mfaEnabled: false,
      lastLogin: 'Just now',
    };
    setOrganizations((prev) => [org, ...prev]);
    setUsers((prev) => [user, ...prev]);
    recordAuditEvent('REGISTER_ORGANIZATION', 'Organization', orgId, '—', input.orgName);
    return {org, user};
  };

  const updateOrgSettings: AppDataContextValue['updateOrgSettings'] = async (next) => {
    if (accessToken) {
      const updated = await updateTenantSettings(accessToken, next.orgId, {
        company_name: next.companyName,
        tax_id: next.taxId,
        primary_city: next.primaryCity,
        default_currency: next.defaultCurrency,
        timezone: next.timezone,
        working_hours_start: next.workingHoursStart,
        working_hours_end: next.workingHoursEnd,
        auto_assign_by_skill: next.autoAssignBySkill,
        require_customer_sign_off: next.requireCustomerSignOff,
        notify_on_sla_warning_minutes: next.notifyOnSlaWarningMinutes,
        two_factor_required: next.twoFactorRequired,
      });
      setOrgSettings(mapBackendSettings(updated));
    } else {
      setOrgSettings(next);
    }
    recordAuditEvent('UPDATE_ORG_SETTINGS', 'OrgSettings', next.orgId, 'Updated', 'Configuration saved');
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? {...n, read: true} : n)));
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({...n, read: true})));
  };

  return (
    <AppDataContext.Provider
      value={{
        organizations,
        users,
        customers,
        locations,
        assets,
        technicians,
        teams,
        serviceRequests,
        workOrders,
        serviceReports,
        pmPlans,
        slaPolicies,
        slaRecords,
        notifications,
        auditLogs,
        integrations,
        orgSettings,
        createServiceRequest,
        updateServiceRequestStatus,
        convertRequestToWorkOrder,
        createWorkOrder,
        updateWorkOrderStatus,
        checkDispatchConflicts,
        assignWorkOrder,
        addWorkLog,
        toggleWorkOrderChecklist,
        addWorkOrderPart,
        submitServiceReport,
        reviewServiceReport,
        acknowledgeReportAsCustomer,
        createCustomer,
        updateCustomer,
        archiveCustomer,
        createServiceLocation,
        createAsset,
        createTeam,
        createPmPlan,
        togglePmPlanStatus,
        createSlaPolicy,
        toggleSlaPolicy,
        inviteUser,
        updateUserStatus,
        updateUserRole,
        createOrganization,
        updateOrganization,
        updateOrganizationStatus,
        registerNewOrganization,
        updateOrgSettings,
        markNotificationRead,
        markAllNotificationsRead,
        recordAuditEvent,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used within AppDataProvider');
  }
  return ctx;
}
