export type RoleKey =
  | 'super_admin'
  | 'org_owner'
  | 'ops_manager'
  | 'dispatcher'
  | 'supervisor'
  | 'technician'
  | 'customer';

export type ModuleKey =
  | 'dashboard'
  | 'service_requests'
  | 'work_orders'
  | 'dispatch'
  | 'customers'
  | 'assets'
  | 'technicians'
  | 'teams'
  | 'service_reports'
  | 'preventive_maintenance'
  | 'sla_management'
  | 'analytics'
  | 'users_roles'
  | 'settings'
  | 'audit_logs'
  | 'notifications'
  | 'platform_admin'
  | 'customer_portal';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'assign';

export type PermissionMatrix = Record<RoleKey, Record<ModuleKey, Record<PermissionAction, boolean>>>;

export type CurrencyCode = 'ETB' | 'USD';

export type OrgStatus = 'Active' | 'Pending' | 'Suspended' | 'Deactivated';

export type ServiceRequestStatus =
  | 'New'
  | 'Under Review'
  | 'Accepted'
  | 'Rejected'
  | 'Needs Info'
  | 'Converted to WO'
  | 'Closed';

export type WorkOrderStatus =
  | 'Draft'
  | 'Open'
  | 'Scheduled'
  | 'Assigned'
  | 'Accepted'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Under Review'
  | 'Approved'
  | 'Closed'
  | 'Cancelled';

export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export type WorkOrderType =
  | 'Corrective'
  | 'Preventive'
  | 'Installation'
  | 'Inspection'
  | 'Emergency'
  | 'General'
  | 'Warranty';

export interface RoleMetadata {
  key: RoleKey;
  label: string;
  shortLabel: string;
  scopeDescription: string;
  defaultRoute: string;
  demoEmail: string;
}

export interface OrganizationTenant {
  id: string;
  name: string;
  domain: string;
  city: string;
  industry: string;
  plan: 'Enterprise' | 'Growth' | 'Starter';
  monthlyFeeEtb: number;
  seatsUsed: number;
  seatsTotal: number;
  status: OrgStatus;
  billingStatus: 'Paid' | 'Past Due' | 'Trial';
  renewalDate: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  branches: string[];
  createdAt: string;
}

export interface UserAccount {
  id: string;
  orgId: string;
  fullName: string;
  initials: string;
  email: string;
  phone: string;
  role: RoleKey;
  status: 'Active' | 'Invited' | 'Suspended';
  mfaEnabled: boolean;
  lastLogin: string;
  customerId?: string;
  technicianId?: string;
  teamId?: string;
}

export interface Customer {
  id: string;
  orgId: string;
  name: string;
  type: 'Business' | 'Individual';
  industry: string;
  primaryContact: string;
  phone: string;
  email: string;
  headOfficeAddress: string;
  city: string;
  contractTier: string;
  status: 'Active' | 'Inactive';
  notes: string;
}

export interface ServiceLocation {
  id: string;
  orgId: string;
  customerId: string;
  name: string;
  tag: 'Primary' | 'Branch' | 'Regional' | 'Site';
  address: string;
  city: string;
  gps: string;
  contactPerson: string;
  contactPhone: string;
  accessInstructions: string;
}

export interface AssetMaintenanceRecord {
  id: string;
  workOrderId: string;
  date: string;
  type: WorkOrderType;
  technicianName: string;
  reportedProblem: string;
  workPerformed: string;
  partsUsed: string;
  result: 'Passed' | 'Follow-up Required';
  costEtb: number;
  nextDue: string;
}

export interface Asset {
  id: string;
  orgId: string;
  customerId: string;
  locationId: string;
  name: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  status: 'Active' | 'Under Maintenance' | 'Decommissioned';
  warrantyStatus: 'Under Warranty' | 'Expiring Soon' | 'Expired';
  installationDate: string;
  commissioningDate: string;
  warrantyExpiration: string;
  documents: { name: string; meta: string }[];
  maintenanceHistory: AssetMaintenanceRecord[];
}

export interface Technician {
  id: string;
  orgId: string;
  name: string;
  initials: string;
  teamId: string;
  teamName: string;
  phone: string;
  email: string;
  city: string;
  availability: 'Available' | 'On Job' | 'Off Duty' | 'On Leave';
  skills: string[];
  certifications: string[];
  activeJobsCount: number;
  completedMonthCount: number;
  firstTimeFixRate: number;
  avgRating: number;
  utilizationPct: number;
}

export interface Team {
  id: string;
  orgId: string;
  name: string;
  specialty: string;
  leadTechId: string;
  leadTechName: string;
  city: string;
  memberIds: string[];
  activeWorkOrders: number;
  capacityPct: number;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  note?: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
}

export interface ServiceRequest {
  id: string;
  orgId: string;
  customerId: string;
  locationId: string;
  assetId?: string;
  title: string;
  description: string;
  category: string;
  priority: PriorityLevel;
  status: ServiceRequestStatus;
  source: 'Customer Portal' | 'Dispatcher Intake' | 'Phone / Email' | 'Preventive Trigger';
  preferredDate: string;
  submittedBy: string;
  submittedAt: string;
  assignedTeamId?: string;
  linkedWorkOrderId?: string;
  rejectionReason?: string;
  timeline: ActivityEvent[];
}

export interface WorkLogEntry {
  id: string;
  timestamp: string;
  note: string;
  author: string;
}

export interface PartUsedEntry {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  unitCostEtb: number;
}

export interface ChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface WorkOrder {
  id: string;
  orgId: string;
  sourceRequestId?: string;
  title: string;
  description: string;
  type: WorkOrderType;
  category: string;
  customerId: string;
  locationId: string;
  assetId?: string;
  assignedTechId?: string;
  assignedTeamId?: string;
  priority: PriorityLevel;
  status: WorkOrderStatus;
  scheduledDate: string; // YYYY-MM-DD
  scheduledStart: string; // HH:mm
  scheduledEnd: string; // HH:mm
  estimatedDurationHours: number;
  slaTargetLabel: string;
  slaRisk: 'On Track' | 'At Risk' | 'Breached';
  estimatedCostEtb: number;
  workLogs: WorkLogEntry[];
  checklist: ChecklistItem[];
  partsUsed: PartUsedEntry[];
  timeline: ActivityEvent[];
  rejectionReason?: string;
}

export interface ServiceReport {
  id: string;
  orgId: string;
  workOrderId: string;
  customerId: string;
  assetId?: string;
  technicianId: string;
  submittedAt: string;
  status: 'Pending Review' | 'Approved' | 'Corrections Requested' | 'Rejected';
  diagnosis: string;
  workPerformed: string;
  recommendations: string;
  checklistResults: ChecklistItem[];
  partsUsed: PartUsedEntry[];
  laborHours: number;
  totalCostEtb: number;
  photosCount: number;
  customerRepName: string;
  customerAcknowledged: boolean;
  customerFeedbackRating?: number;
  customerFeedbackComment?: string;
  supervisorReviewer?: string;
  supervisorDecisionNote?: string;
  reviewedAt?: string;
}

export interface PreventiveMaintenancePlan {
  id: string;
  orgId: string;
  name: string;
  customerId: string;
  locationId: string;
  assetId: string;
  frequency: 'Monthly' | 'Quarterly' | 'Semi-Annual' | 'Annual' | '500 Engine Hours';
  nextRunDate: string;
  assignedTeamId: string;
  estimatedDurationHours: number;
  status: 'Active' | 'Paused';
  autoGenerateWo: boolean;
  lastGeneratedWoId?: string;
  checklistTemplate: string[];
}

export interface SlaPolicy {
  id: string;
  orgId: string;
  name: string;
  priority: PriorityLevel;
  responseTargetMinutes: number;
  resolutionTargetHours: number;
  coverageHours: '24/7 Emergency' | 'Business Hours (08:00–17:30 EAT)' | 'Extended (07:00–20:00 EAT)';
  escalationEmail: string;
  active: boolean;
}

export interface SlaRecord {
  id: string;
  orgId: string;
  workOrderId: string;
  customerId: string;
  policyName: string;
  priority: PriorityLevel;
  responseElapsedMinutes: number;
  responseTargetMinutes: number;
  resolutionRemainingLabel: string;
  status: 'Met' | 'At Risk' | 'Breached' | 'In Progress';
}

export interface AppNotification {
  id: string;
  orgId: string;
  title: string;
  message: string;
  category: 'Assignment' | 'SLA Alert' | 'Approval' | 'Customer Request' | 'Platform';
  severity: 'info' | 'warning' | 'danger' | 'success';
  timestamp: string;
  read: boolean;
  targetRoute: string;
  roleScope?: RoleKey[];
  customerId?: string;
}

export interface AuditLogEntry {
  id: string;
  orgId: string;
  timestamp: string;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string;
  oldValue: string;
  newValue: string;
}

export interface PlatformIntegration {
  id: string;
  name: string;
  category: 'SMS Gateway' | 'Email Relay' | 'Telemetry Webhook' | 'ERP Billing';
  provider: string;
  status: 'Operational' | 'Degraded';
  uptimePct: number;
  lastChecked: string;
}

export interface OrgSettings {
  orgId: string;
  companyName: string;
  taxId: string;
  primaryCity: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  autoAssignBySkill: boolean;
  requireCustomerSignOff: boolean;
  notifyOnSlaWarningMinutes: number;
  twoFactorRequired: boolean;
}
