import React, {useMemo, useState} from 'react';
import {History, Lock, Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {Card, EmptyState} from '../../components/ui/Primitives';

export const AuditLogsPage: React.FC = () => {
  const {currentUser} = useAuth();
  const {auditLogs} = useAppData();

  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');

  const isSuperAdmin = currentUser?.role === 'super_admin';

  const scopedLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs
      .filter((log) => (isSuperAdmin ? true : log.orgId !== 'PLATFORM'))
      .filter((log) => {
        if (entityFilter !== 'all' && log.entityType !== entityFilter) return false;
        if (!q) return true;
        return (
          log.userName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.entityId.toLowerCase().includes(q) ||
          log.newValue.toLowerCase().includes(q)
        );
      });
  }, [auditLogs, isSuperAdmin, search, entityFilter]);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Immutable Security Audit Trail</h1>
          <p className="text-body-md text-on-surface-muted">
            Read-only tamper-evident ledger recording authentication, role updates, dispatches, and approvals.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-card border border-outline text-label-md text-on-surface">
          <Lock className="w-4 h-4 text-accent" aria-hidden="true" />
          Append-Only · Read-Only
        </span>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, entity ID, or change value..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by entity type"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
        >
          <option value="all">All Entities</option>
          <option value="WorkOrder">WorkOrder</option>
          <option value="ServiceRequest">ServiceRequest</option>
          <option value="ServiceReport">ServiceReport</option>
          <option value="RolePermission">RolePermission</option>
          <option value="Organization">Organization</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {scopedLogs.length === 0 ? (
          <EmptyState
            icon={<History className="w-5 h-5" />}
            title="No audit events match"
            description="Adjust search terms or entity filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Timestamp</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">User & Role</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Action</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Entity</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">IP Address</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Old Value</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">New Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {scopedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-subtle">
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">{log.timestamp}</td>
                    <td className="px-4 py-3">
                      <p className="text-label-md text-on-surface">{log.userName}</p>
                      <p className="text-body-sm text-on-surface-muted">{log.userRole}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface">{log.action}</td>
                    <td className="px-4 py-3">
                      <span className="text-body-sm text-on-surface-muted">{log.entityType} · </span>
                      <span className="font-mono text-mono-sm text-secondary">{log.entityId}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {log.ipAddress}
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface-muted">{log.oldValue}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface font-medium">{log.newValue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default AuditLogsPage;
