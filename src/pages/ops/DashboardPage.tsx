import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Inbox,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, KpiCard, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';

const WEEKLY_SERIES = [
  {day: 'Mon', completed: 14, slaPct: 96},
  {day: 'Tue', completed: 18, slaPct: 94},
  {day: 'Wed', completed: 16, slaPct: 98},
  {day: 'Thu', completed: 21, slaPct: 95},
  {day: 'Fri', completed: 19, slaPct: 97},
  {day: 'Sat', completed: 9, slaPct: 100},
];

export const DashboardPage: React.FC = () => {
  const {currentUser, formatCurrency, hasPermission} = useAuth();
  const {workOrders, serviceRequests, technicians, customers, serviceReports, auditLogs} = useAppData();
  const {navigate} = useRouter();

  const openWoCount = workOrders.filter((w) => !['Closed', 'Cancelled', 'Approved'].includes(w.status)).length;
  const unassignedCount = workOrders.filter((w) => !w.assignedTechId && w.status === 'Open').length;
  const pendingSrCount = serviceRequests.filter((sr) => sr.status === 'New' || sr.status === 'Under Review').length;
  const pendingReportsCount = serviceReports.filter((r) => r.status === 'Pending Review').length;
  const atRiskCount = workOrders.filter((w) => w.slaRisk !== 'On Track').length;
  const monthlyEstimatedRevenue = workOrders.reduce((acc, w) => acc + w.estimatedCostEtb, 0);

  const urgentJobs = workOrders.filter((w) => w.priority === 'Critical' || w.priority === 'High').slice(0, 5);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Operations Command Center</h1>
          <p className="text-body-md text-on-surface-muted mt-0.5">
            Welcome back, {currentUser?.fullName}. Live view of service requests, dispatch load, and SLA compliance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission('dispatch', 'view') ? (
            <Button variant="secondary" onClick={() => navigate('/dispatch')}>
              Open Dispatch Board
            </Button>
          ) : null}
          {hasPermission('work_orders', 'create') ? (
            <Button variant="primary" onClick={() => navigate('/work-orders')}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Manage Work Orders
            </Button>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Work Orders"
          value={openWoCount}
          sublabel={`${unassignedCount} awaiting technician dispatch`}
          tone="secondary"
          icon={<ClipboardList className="w-5 h-5" />}
          onClick={() => navigate('/work-orders')}
        />
        <KpiCard
          label="Open Service Requests"
          value={pendingSrCount}
          sublabel="New or under intake review"
          tone="warning"
          icon={<Inbox className="w-5 h-5" />}
          onClick={() => navigate('/service-requests')}
        />
        <KpiCard
          label="SLA At-Risk Jobs"
          value={atRiskCount}
          sublabel="96.4% 30-day attainment"
          tone={atRiskCount > 0 ? 'danger' : 'success'}
          icon={<ShieldCheck className="w-5 h-5" />}
          onClick={() => navigate('/sla-management')}
        />
        <KpiCard
          label="Pipeline Service Value"
          value={formatCurrency(monthlyEstimatedRevenue)}
          sublabel={`${pendingReportsCount} report(s) pending review`}
          tone="success"
          icon={<CheckCircle2 className="w-5 h-5" />}
          onClick={() => navigate('/service-reports')}
        />
      </div>

      {/* Main Analytics + Action Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Weekly Output Chart */}
        <Card className="xl:col-span-7 p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Weekly Field Completion & SLA Attainment
              </h2>
              <p className="text-body-sm text-on-surface-muted">
                Completed work orders vs daily SLA target compliance
              </p>
            </div>
            <span className="font-mono text-mono-sm text-accent bg-accent-container text-on-accent-container px-2.5 py-1 rounded-xs">
              Avg 96.7% SLA
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 540 190" className="w-full min-w-[420px] h-48" role="img" aria-label="Weekly work order completion chart">
              <line x1="36" y1="150" x2="520" y2="150" className="stroke-outline-strong" strokeWidth="1" />
              <line x1="36" y1="100" x2="520" y2="100" className="stroke-outline" strokeDasharray="4 4" strokeWidth="1" />
              <line x1="36" y1="50" x2="520" y2="50" className="stroke-outline" strokeDasharray="4 4" strokeWidth="1" />
              {WEEKLY_SERIES.map((item, idx) => {
                const x = 62 + idx * 78;
                const barH = Math.round((item.completed / 24) * 115);
                const y = 150 - barH;
                return (
                  <g key={item.day}>
                    <rect
                      x={x}
                      y={y}
                      width="36"
                      height={barH}
                      rx="4"
                      className="fill-secondary/85 hover:fill-secondary transition-colors"
                    />
                    <text
                      x={x + 18}
                      y={y - 6}
                      textAnchor="middle"
                      className="fill-on-surface text-[11px] font-mono"
                    >
                      {item.completed}
                    </text>
                    <text
                      x={x + 18}
                      y="170"
                      textAnchor="middle"
                      className="fill-on-surface-muted text-[11px]"
                    >
                      {item.day}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </Card>

        {/* Technician Availability & Utilization */}
        <Card className="xl:col-span-5 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">Field Crew Availability</h2>
              <p className="text-body-sm text-on-surface-muted">Live technician load & shift utilization</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate('/technicians')}>
              All Technicians
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            {technicians.map((tech) => (
              <button
                key={tech.id}
                type="button"
                onClick={() => navigate(`/technicians/${tech.id}`)}
                className="p-3 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center text-label-md font-label shrink-0">
                    {tech.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-label-md text-on-surface truncate">{tech.name}</p>
                    <p className="text-body-sm text-on-surface-muted truncate">
                      {tech.teamName} · {tech.activeJobsCount} active
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-mono-sm text-on-surface tabular-nums">{tech.utilizationPct}%</span>
                  <StatusBadge status={tech.availability} />
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Urgent Work Orders + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-8 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-outline flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning" aria-hidden="true" />
              <h2 className="font-headline text-headline-sm text-on-surface">Priority Work Orders</h2>
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate('/work-orders')}>
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">WO #</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">Title & Customer</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">Priority</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">Scheduled</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {urgentJobs.map((wo) => {
                  const cust = customers.find((c) => c.id === wo.customerId);
                  return (
                    <tr
                      key={wo.id}
                      onClick={() => navigate(`/work-orders/${wo.id}`)}
                      className="hover:bg-surface-subtle cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{wo.id}</td>
                      <td className="px-4 py-3">
                        <p className="text-label-md text-on-surface">{wo.title}</p>
                        <p className="text-body-sm text-on-surface-muted">{cust?.name}</p>
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={wo.priority} />
                      </td>
                      <td className="px-4 py-3 text-body-sm text-on-surface tabular-nums">
                        {wo.scheduledDate} · {wo.scheduledStart}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={wo.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="xl:col-span-4 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-on-surface flex items-center gap-2">
              <Clock className="w-4 h-4 text-secondary" aria-hidden="true" />
              Recent System Trail
            </h2>
            {hasPermission('audit_logs', 'view') ? (
              <Button size="sm" variant="ghost" onClick={() => navigate('/audit-logs')}>
                Audit Log
              </Button>
            ) : null}
          </div>
          <div className="flex flex-col divide-y divide-outline">
            {auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-mono-sm text-on-surface">{log.action}</span>
                  <span className="text-body-sm text-on-surface-muted tabular-nums">{log.timestamp.split(',')[1]}</span>
                </div>
                <p className="text-body-sm text-on-surface-muted">
                  {log.userName} · {log.entityId} → <span className="text-on-surface">{log.newValue}</span>
                </p>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-outline flex items-center justify-between text-body-sm text-on-surface-muted">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> {customers.length} Active Accounts
            </span>
            <span>{workOrders.length} Total WOs</span>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default DashboardPage;
