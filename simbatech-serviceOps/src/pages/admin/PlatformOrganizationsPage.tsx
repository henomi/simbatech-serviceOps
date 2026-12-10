import React, {useMemo, useState} from 'react';
import {Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {ROLE_METADATA} from '../../data/seedData';
import {OrgStatus} from '../../types/domain';
import {Button, Card, StatusBadge, Tabs} from '../../components/ui/Primitives';

export const PlatformOrganizationsPage: React.FC = () => {
  const {formatCurrency} = useAuth();
  const {organizations, users, auditLogs} = useAppData();
  const {navigate} = useRouter();

  const [govTab, setGovTab] = useState('orgs');
  const [statusFilter, setStatusFilter] = useState<'all' | OrgStatus>('all');
  const [search, setSearch] = useState('');

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q) || o.city.toLowerCase().includes(q);
    });
  }, [organizations, statusFilter, search]);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">
          Organizations & Platform Governance
        </h1>
        <p className="text-body-md text-on-surface-muted">
          Manage tenant organization statuses, SaaS subscriptions, global users, security audit logs, and platform settings.
        </p>
      </div>

      <Tabs
        activeId={govTab}
        onChange={setGovTab}
        tabs={[
          {id: 'orgs', label: 'Organizations', count: organizations.length},
          {id: 'subs', label: 'Subscriptions'},
          {id: 'users', label: 'Global Users'},
          {id: 'audit', label: 'Security & Audit Logs'},
          {id: 'settings', label: 'Platform Settings'},
        ]}
      />

      {govTab === 'orgs' ? (
        <>
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'Active', 'Pending', 'Suspended', 'Deactivated'] as const).map((st) => (
                <Button
                  key={st}
                  size="sm"
                  variant={statusFilter === st ? 'primary' : 'secondary'}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'all' ? 'All' : st}
                </Button>
              ))}
            </div>
            <div className="relative min-w-56">
              <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search organization or ID..."
                className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-left border-collapse">
                <thead className="bg-surface-subtle border-b border-outline">
                  <tr>
                    <th className="px-4 py-3 text-label-md text-on-surface">Org ID</th>
                    <th className="px-4 py-3 text-label-md text-on-surface">Organization</th>
                    <th className="px-4 py-3 text-label-md text-on-surface">Subscription Plan</th>
                    <th className="px-4 py-3 text-label-md text-on-surface">Seats</th>
                    <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                    <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {filteredOrgs.map((org) => (
                    <tr key={org.id} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{org.id}</td>
                      <td className="px-4 py-3">
                        <p className="text-label-md text-on-surface">{org.name}</p>
                        <p className="text-body-sm text-on-surface-muted">
                          {org.domain} · {org.city}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-body-sm text-on-surface">
                        {org.plan} ({formatCurrency(org.monthlyFeeEtb)}/mo)
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                        {org.seatsUsed} / {org.seatsTotal}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={org.status} pill />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => navigate(`/admin/organizations/${org.id}`)}
                        >
                          Manage
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}

      {govTab === 'subs' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Organization</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Tier</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Monthly Fee</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Renewal Date</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Billing Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {organizations.map((org) => (
                  <tr key={org.id}>
                    <td className="px-4 py-3 text-label-md text-on-surface">{org.name}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface">{org.plan}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                      {formatCurrency(org.monthlyFeeEtb)}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                      {org.renewalDate}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={org.billingStatus} pill />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {govTab === 'users' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">User</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Organization</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">System Role</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">MFA</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Last Login</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="text-label-md text-on-surface">{u.fullName}</p>
                      <p className="text-body-sm text-on-surface-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted">{u.orgId}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface">{ROLE_METADATA[u.role].label}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.mfaEnabled ? 'Active' : 'Pending'} pill />
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {u.lastLogin}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {govTab === 'audit' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Timestamp</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Actor</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Action</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Target</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {auditLogs.slice(0, 8).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">{log.timestamp}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface">{log.userName}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface">{log.action}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{log.entityId}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {log.ipAddress}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {govTab === 'settings' ? (
        <Card className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Default Data Residency</span>
            <input
              type="text"
              readOnly
              value="Ethiopia / East Africa (Isolated Tenant Schemas)"
              className="px-3 py-2 rounded-sm bg-surface-subtle border border-outline text-body-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Platform Admin MFA Policy</span>
            <input
              type="text"
              readOnly
              value="Hardware Key or TOTP Required"
              className="px-3 py-2 rounded-sm bg-surface-subtle border border-outline text-body-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Default Trial Window</span>
            <input
              type="text"
              defaultValue="14 Days"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Scheduled Maintenance Window</span>
            <input
              type="text"
              defaultValue="Sunday 01:00–03:00 EAT"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
            />
          </label>
        </Card>
      ) : null}
    </div>
  );
};

export default PlatformOrganizationsPage;
