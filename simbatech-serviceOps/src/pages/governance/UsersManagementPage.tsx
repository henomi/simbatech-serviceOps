import React, {useMemo, useState} from 'react';
import {Plus, Search, Shield} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {ROLE_METADATA} from '../../data/seedData';
import {RoleKey} from '../../types/domain';
import {Button, Card, Modal, StatusBadge} from '../../components/ui/Primitives';

const TENANT_ROLES: RoleKey[] = ['org_owner', 'ops_manager', 'dispatcher', 'supervisor', 'technician', 'customer'];

export const UsersManagementPage: React.FC = () => {
  const {hasPermission, currentCompany} = useAuth();
  const {users, inviteUser, updateUserStatus, updateUserRole} = useAppData();
  const {navigate} = useRouter();

  const [search, setSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<RoleKey>('technician');

  const tenantUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => !currentCompany?.id || u.orgId === currentCompany.id)
      .filter((u) => !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [users, search, currentCompany?.id]);

  const canCreate = hasPermission('users_roles', 'create');
  const canEdit = hasPermission('users_roles', 'edit');

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await inviteUser({fullName, email, phone, role});
    setInviteOpen(false);
    setFullName('');
    setEmail('');
    setPhone('');
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Users & Access Management</h1>
          <p className="text-body-md text-on-surface-muted">
            Invite staff members, assign operational roles, and manage MFA & account activation status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={() => navigate('/roles-matrix')}>
            <Shield className="w-4 h-4" />
            Role & Permission Matrix
          </Button>
          {canCreate ? (
            <Button variant="primary" onClick={() => setInviteOpen(true)}>
              <Plus className="w-4 h-4" />
              Invite User
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff name or email..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-4 py-3 text-label-md text-on-surface">User</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Role</th>
                <th className="px-4 py-3 text-label-md text-on-surface">MFA</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Last Login</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {tenantUsers.map((u) => (
                <tr key={u.id} className="hover:bg-surface-subtle">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center text-label-sm font-label shrink-0">
                        {u.initials}
                      </div>
                      <div>
                        <p className="text-label-md text-on-surface">{u.fullName}</p>
                        <p className="text-body-sm text-on-surface-muted">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {canEdit ? (
                      <select
                        aria-label={`Change role for ${u.fullName}`}
                        value={u.role}
                        onChange={(e) => updateUserRole(u.id, e.target.value as RoleKey)}
                        className="px-2.5 py-1 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
                      >
                        {TENANT_ROLES.map((rk) => (
                          <option key={rk} value={rk}>
                            {ROLE_METADATA[rk].label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-body-sm text-on-surface">{ROLE_METADATA[u.role].label}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.mfaEnabled ? 'Active' : 'Pending'} />
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {u.lastLogin}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          updateUserStatus(u.id, u.status === 'Active' ? 'Suspended' : 'Active')
                        }
                      >
                        {u.status === 'Active' ? 'Suspend' : 'Activate'}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite Organization User">
        <form id="invite-user-form" onSubmit={handleInvite} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Full Name *</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Work Email *</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Phone *</span>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+251 911 XXX XXX"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Assigned Role *</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as RoleKey)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {TENANT_ROLES.map((rk) => (
                <option key={rk} value={rk}>
                  {ROLE_METADATA[rk].label}
                </option>
              ))}
            </select>
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setInviteOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="invite-user-form" variant="primary">
            Send Invitation
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default UsersManagementPage;
