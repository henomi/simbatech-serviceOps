import React from 'react';
import {BarChart3, CheckCircle2, Clock, ShieldCheck} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {Card, KpiCard} from '../../components/ui/Primitives';

export const AnalyticsPage: React.FC = () => {
  const {formatCurrency} = useAuth();
  const {workOrders, technicians, serviceReports} = useAppData();

  const totalCost = workOrders.reduce((acc, w) => acc + w.estimatedCostEtb, 0);
  const avgFtf = Math.round(
    technicians.reduce((acc, t) => acc + t.firstTimeFixRate, 0) / Math.max(1, technicians.length),
  );

  const byType = ['Corrective', 'Preventive', 'Emergency', 'Inspection', 'Installation'].map((type) => ({
    type,
    count: workOrders.filter((w) => w.type === type).length,
  }));

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Operations Analytics & Performance</h1>
        <p className="text-body-md text-on-surface-muted">
          Track field crew productivity, first-time fix rate, SLA adherence, and billable service volume.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Active & Completed WOs" value={workOrders.length} tone="secondary" icon={<BarChart3 className="w-5 h-5" />} />
        <KpiCard label="Avg First-Time Fix Rate" value={`${avgFtf}%`} tone="success" icon={<CheckCircle2 className="w-5 h-5" />} />
        <KpiCard label="Mean Time to Repair (MTTR)" value="2.4 hrs" tone="neutral" icon={<Clock className="w-5 h-5" />} />
        <KpiCard label="Service Portfolio Value" value={formatCurrency(totalCost)} sublabel={`${serviceReports.length} filed reports`} tone="success" icon={<ShieldCheck className="w-5 h-5" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">Work Orders by Service Type</h2>
          <div className="flex flex-col gap-3">
            {byType.map((item) => {
              const pct = Math.max(8, Math.round((item.count / Math.max(1, workOrders.length)) * 100));
              return (
                <div key={item.type} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-on-surface font-medium">{item.type}</span>
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {item.count} WOs
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                    <div className="h-full rounded-full bg-secondary" style={{width: `${pct}%`}} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-6 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">Technician Output Leaderboard</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-3 py-2 text-label-md text-on-surface">Technician</th>
                  <th className="px-3 py-2 text-label-md text-on-surface text-right">Jobs (30d)</th>
                  <th className="px-3 py-2 text-label-md text-on-surface text-right">FTF %</th>
                  <th className="px-3 py-2 text-label-md text-on-surface text-right">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {technicians.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2.5 text-body-sm text-on-surface font-medium">{t.name}</td>
                    <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                      {t.completedMonthCount}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-mono-sm text-accent text-right tabular-nums">
                      {t.firstTimeFixRate}%
                    </td>
                    <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface-muted text-right tabular-nums">
                      {t.utilizationPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default AnalyticsPage;
