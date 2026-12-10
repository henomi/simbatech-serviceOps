import React, {useState} from 'react';
import {KeyRound} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {ROLE_METADATA} from '../../data/seedData';
import {ModuleKey, PermissionAction, RoleKey} from '../../types/domain';
import {Card} from '../../components/ui/Primitives';

const ROLES_ORDER: RoleKey[] = [
  'org_owner',
  'ops_manager',
  'dispatcher',
  'supervisor',
  'technician',
  'customer',
  'super_admin',
];

const MATRIX_MODULES: {key: ModuleKey; label: string}[] = [
  {key: 'dashboard', label: 'Dashboard'},
  {key: 'service_requests', label: 'Service Requests'},
  {key: 'work_orders', label: 'Work Orders'},
  {key: 'dispatch', label: 'Dispatch'},
  {key: 'customers', label: 'Customers'},
  {key: 'assets', label: 'Assets'},
  {key: 'technicians', label: 'Technicians'},
  {key: 'teams', label: 'Teams'},
  {key: 'service_reports', label: 'Service Reports'},
  {key: 'preventive_maintenance', label: 'Preventive Maint.'},
  {key: 'sla_management', label: 'SLA Management'},
  {key: 'analytics', label: 'Analytics'},
  {key: 'users_roles', label: 'Users & Roles'},
  {key: 'settings', label: 'Settings'},
  {key: 'audit_logs', label: 'Audit Logs'},
  {key: 'customer_portal', label: 'Customer Portal'},
  {key: 'platform_admin', label: 'Platform Control'},
];

const ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'assign'];

export const RolePermissionsPage: React.FC = () => {
  const {permissionMatrix, togglePermission, hasPermission} = useAuth();
  const {recordAuditEvent} = useAppData();

  const [selectedRole, setSelectedRole] = useState<RoleKey>('dispatcher');
  const canEdit = hasPermission('users_roles', 'edit');

  const handleToggle = (mod: ModuleKey, action: PermissionAction) => {
    if (!canEdit) return;
    const prevVal = permissionMatrix[selectedRole][mod][action];
    togglePermission(selectedRole, mod, action);
    recordAuditEvent(
      'UPDATE_PERMISSION_MATRIX',
      'RolePermission',
      `${selectedRole}.${mod}`,
      `${action}: ${prevVal}`,
      `${action}: ${!prevVal}`,
    );
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Role & Permission Matrix</h1>
        <p className="text-body-md text-on-surface-muted">
          Configure granular RBAC permissions across all 7 ServiceOps roles. Changes immediately govern route middleware and UI actions.
        </p>
      </div>

      {/* Role Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {ROLES_ORDER.map((rk) => {
          const active = rk === selectedRole;
          return (
            <button
              key={rk}
              type="button"
              onClick={() => setSelectedRole(rk)}
              className={`px-3.5 py-2 rounded-sm text-label-md font-label border transition-colors ${
                active
                  ? 'bg-secondary text-on-secondary border-secondary'
                  : 'bg-surface-card text-on-surface border-outline-strong hover:bg-surface-subtle'
              }`}
            >
              {ROLE_METADATA[rk].label}
            </button>
          );
        })}
      </div>

      <Card className="p-4 bg-primary-tint/50 border-outline flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-4 h-4 text-secondary shrink-0" />
          <div>
            <p className="text-label-md text-on-surface">{ROLE_METADATA[selectedRole].label}</p>
            <p className="text-body-sm text-on-surface-muted">{ROLE_METADATA[selectedRole].scopeDescription}</p>
          </div>
        </div>
        <span className="font-mono text-mono-sm text-on-surface-muted">
          Default Landing: {ROLE_METADATA[selectedRole].defaultRoute}
        </span>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-4 py-3 text-label-md text-on-surface">Module</th>
                {ACTIONS.map((a) => (
                  <th key={a} className="px-4 py-3 text-label-md text-on-surface text-center capitalize">
                    {a}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {MATRIX_MODULES.map((mod) => {
                const rowPerms = permissionMatrix[selectedRole][mod.key];
                return (
                  <tr key={mod.key} className="hover:bg-surface-subtle">
                    <td className="px-4 py-3 text-label-md text-on-surface">{mod.label}</td>
                    {ACTIONS.map((action) => {
                      const enabled = Boolean(rowPerms?.[action]);
                      return (
                        <td key={action} className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${ROLE_METADATA[selectedRole].label} ${mod.label} ${action}`}
                            checked={enabled}
                            disabled={!canEdit}
                            onChange={() => handleToggle(mod.key, action)}
                            className="w-4 h-4 rounded-xs border-outline-strong text-secondary focus:ring-secondary cursor-pointer disabled:cursor-not-allowed"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export default RolePermissionsPage;
