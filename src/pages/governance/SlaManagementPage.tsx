import React, {useState} from 'react';
import {Plus, ShieldCheck} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {PriorityLevel, SlaPolicy} from '../../types/domain';
import {Button, Card, KpiCard, Modal, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';

export const SlaManagementPage: React.FC = () => {
  const {hasPermission} = useAuth();
  const {slaPolicies, slaRecords, customers, createSlaPolicy, toggleSlaPolicy} = useAppData();
  const {navigate} = useRouter();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [responseMin, setResponseMin] = useState(60);
  const [resolutionHrs, setResolutionHrs] = useState(8);
  const [coverageHours, setCoverageHours] = useState<SlaPolicy['coverageHours']>('Business Hours (08:00–17:30 EAT)');
  const [escalationEmail, setEscalationEmail] = useState('dispatch@simbatech.et');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createSlaPolicy({
      name,
      priority,
      responseTargetMinutes: responseMin,
      resolutionTargetHours: resolutionHrs,
      coverageHours,
      escalationEmail,
    });
    setCreateOpen(false);
    setName('');
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-headline text-headline-lg text-on-surface">SLA Policies & Compliance</h1>
            <span className="px-2 py-0.5 rounded-xs bg-accent-container text-on-accent-container text-label-sm">
              Phase 2
            </span>
          </div>
          <p className="text-body-md text-on-surface-muted">
            Define response and resolution commitments by priority tier and track active SLA clocks.
          </p>
        </div>
        {hasPermission('sla_management', 'create') ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" />
            New SLA Policy
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="30-Day SLA Attainment" value="96.4%" tone="success" icon={<ShieldCheck className="w-5 h-5" />} />
        <KpiCard
          label="Active SLA Policies"
          value={slaPolicies.filter((p) => p.active).length}
          tone="secondary"
        />
        <KpiCard
          label="Jobs At Risk"
          value={slaRecords.filter((r) => r.status === 'At Risk' || r.status === 'Breached').length}
          tone="warning"
        />
      </div>

      {/* Policies */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-outline">
          <h2 className="font-headline text-headline-sm text-on-surface">Configured SLA Policies</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-4 py-3 text-label-md text-on-surface">Policy Name</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Priority</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Response Target</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Resolution Target</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Coverage Window</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {slaPolicies.map((pol) => (
                <tr key={pol.id} className="hover:bg-surface-subtle">
                  <td className="px-4 py-3">
                    <p className="text-label-md text-on-surface">{pol.name}</p>
                    <p className="text-body-sm text-on-surface-muted">{pol.escalationEmail}</p>
                  </td>
                  <td className="px-4 py-3">
                    <PriorityBadge priority={pol.priority} />
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                    {pol.responseTargetMinutes} min
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                    {pol.resolutionTargetHours} hrs
                  </td>
                  <td className="px-4 py-3 text-body-sm text-on-surface">{pol.coverageHours}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={pol.active ? 'Active' : 'Paused'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="secondary" onClick={() => toggleSlaPolicy(pol.id)}>
                      {pol.active ? 'Disable' : 'Enable'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Live SLA Records */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-outline">
          <h2 className="font-headline text-headline-sm text-on-surface">Live Work Order SLA Clocks</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-4 py-3 text-label-md text-on-surface">Work Order</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Customer</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Policy</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Response Elapsed</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Resolution Window</th>
                <th className="px-4 py-3 text-label-md text-on-surface">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {slaRecords.map((rec) => {
                const cust = customers.find((c) => c.id === rec.customerId);
                return (
                  <tr
                    key={rec.id}
                    onClick={() => navigate(`/work-orders/${rec.workOrderId}`)}
                    className="hover:bg-surface-subtle cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{rec.workOrderId}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface">{cust?.name}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface">{rec.policyName}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                      {rec.responseElapsedMinutes} / {rec.responseTargetMinutes} min
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface tabular-nums">
                      {rec.resolutionRemainingLabel}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={rec.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create SLA Policy">
        <form id="create-sla-form" onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Policy Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Priority</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Coverage Window</span>
            <select
              value={coverageHours}
              onChange={(e) => setCoverageHours(e.target.value as SlaPolicy['coverageHours'])}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="24/7 Emergency">24/7 Emergency</option>
              <option value="Extended (07:00–20:00 EAT)">Extended (07:00–20:00 EAT)</option>
              <option value="Business Hours (08:00–17:30 EAT)">Business Hours (08:00–17:30 EAT)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Response Target (min)</span>
            <input
              type="number"
              min={5}
              value={responseMin}
              onChange={(e) => setResponseMin(Number(e.target.value))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Resolution Target (hrs)</span>
            <input
              type="number"
              min={1}
              value={resolutionHrs}
              onChange={(e) => setResolutionHrs(Number(e.target.value))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Escalation Email</span>
            <input
              type="email"
              value={escalationEmail}
              onChange={(e) => setEscalationEmail(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-sla-form" variant="primary">
            Save Policy
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default SlaManagementPage;
