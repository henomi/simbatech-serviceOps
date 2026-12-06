import React, {useMemo, useState} from 'react';
import {FileCheck, Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, EmptyState, StatusBadge} from '../../components/ui/Primitives';

export const ServiceReportsPage: React.FC = () => {
  const {formatCurrency} = useAuth();
  const {serviceReports, customers, technicians} = useAppData();
  const {navigate} = useRouter();

  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return serviceReports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === r.customerId)?.name.toLowerCase() ?? '';
      const tech = technicians.find((t) => t.id === r.technicianId)?.name.toLowerCase() ?? '';
      return (
        r.id.toLowerCase().includes(q) ||
        r.workOrderId.toLowerCase().includes(q) ||
        cust.includes(q) ||
        tech.includes(q)
      );
    });
  }, [serviceReports, customers, technicians, statusFilter, search]);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Service Reports Review Queue</h1>
        <p className="text-body-md text-on-surface-muted">
          Audit submitted field technician diagnosis, inspection results, parts usage, and customer sign-off.
        </p>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search report #, WO #, customer, or technician..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by review status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
        >
          <option value="all">All Review States</option>
          <option value="Pending Review">Pending Review</option>
          <option value="Approved">Approved</option>
          <option value="Corrections Requested">Corrections Requested</option>
          <option value="Rejected">Rejected</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<FileCheck className="w-5 h-5" />}
            title="No service reports match"
            description="No reports match the current review status or search filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Report #</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Work Order</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Customer</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Technician</th>
                  <th className="px-4 py-3 text-label-md text-on-surface text-right">Total Cost</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                  <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((rpt) => {
                  const cust = customers.find((c) => c.id === rpt.customerId);
                  const tech = technicians.find((t) => t.id === rpt.technicianId);
                  return (
                    <tr key={rpt.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{rpt.id}</td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface">{rpt.workOrderId}</td>
                      <td className="px-4 py-3 text-body-sm text-on-surface">{cust?.name}</td>
                      <td className="px-4 py-3 text-body-sm text-on-surface">{tech?.name}</td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                        {formatCurrency(rpt.totalCostEtb)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={rpt.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant={rpt.status === 'Pending Review' ? 'primary' : 'secondary'}
                          onClick={() => navigate(`/service-reports/${rpt.id}`)}
                        >
                          {rpt.status === 'Pending Review' ? 'Inspect & Approve' : 'View'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default ServiceReportsPage;
