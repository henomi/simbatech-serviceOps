import React, {useState} from 'react';
import {CalendarClock, Pause, Play, Plus} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {PreventiveMaintenancePlan} from '../../types/domain';
import {Button, Card, Modal, StatusBadge} from '../../components/ui/Primitives';

export const PreventiveMaintenancePage: React.FC = () => {
  const {hasPermission} = useAuth();
  const {pmPlans, customers, assets, teams, createPmPlan, togglePmPlanStatus, createWorkOrder} = useAppData();
  const {navigate} = useRouter();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [assetId, setAssetId] = useState(assets[0]?.id ?? '');
  const [frequency, setFrequency] = useState<PreventiveMaintenancePlan['frequency']>('Quarterly');
  const [nextRunDate, setNextRunDate] = useState('15 Jan 2027');
  const [assignedTeamId, setAssignedTeamId] = useState(teams[0]?.id ?? '');
  const [duration, setDuration] = useState(3);
  const [actionError, setActionError] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assets.find((a) => a.id === assetId);
    createPmPlan({
      name,
      customerId: asset?.customerId ?? customerId,
      locationId: asset?.locationId ?? 'LOC-01',
      assetId,
      frequency,
      nextRunDate,
      assignedTeamId,
      estimatedDurationHours: duration,
      autoGenerateWo: true,
      checklistTemplate: ['OEM inspection & fluid check', 'Operational load verification'],
    });
    setCreateOpen(false);
    setName('');
  };

  const handleRunNow = async (plan: PreventiveMaintenancePlan) => {
    const asset = assets.find((a) => a.id === plan.assetId);
    setActionError('');
    try {
      const wo = await createWorkOrder({
        title: `PM Execution: ${plan.name}`,
        description: `Preventive Maintenance triggered from schedule ${plan.id}.`,
        type: 'Preventive',
        category: asset?.category ?? 'Power Generation',
        customerId: plan.customerId,
        locationId: plan.locationId,
        assetId: plan.assetId,
        priority: 'Medium',
        scheduledDate: '2026-12-06',
        scheduledStart: '09:00',
        estimatedDurationHours: plan.estimatedDurationHours,
      });
      navigate(`/work-orders/${wo.id}`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to create work order.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      {actionError ? (
        <div role="alert" className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {actionError}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-headline text-headline-lg text-on-surface">Preventive Maintenance Plans</h1>
            <span className="px-2 py-0.5 rounded-xs bg-accent-container text-on-accent-container text-label-sm">
              Phase 2
            </span>
          </div>
          <p className="text-body-md text-on-surface-muted">
            Automate recurring equipment service intervals and generate scheduled preventive work orders.
          </p>
        </div>
        {hasPermission('preventive_maintenance', 'create') ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" />
            New PM Plan
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {pmPlans.map((plan) => {
          const cust = customers.find((c) => c.id === plan.customerId);
          const asset = assets.find((a) => a.id === plan.assetId);
          const team = teams.find((t) => t.id === plan.assignedTeamId);
          return (
            <Card key={plan.id} className="p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-mono-sm text-secondary">{plan.id}</span>
                  <h2 className="font-title text-title-md text-on-surface mt-0.5">{plan.name}</h2>
                  <p className="text-body-sm text-on-surface-muted">{cust?.name}</p>
                </div>
                <StatusBadge status={plan.status} />
              </div>

              <div className="text-body-sm flex flex-col gap-1.5">
                <p className="text-on-surface">
                  Asset: <span className="font-medium">{asset?.name}</span>
                </p>
                <p className="text-on-surface-muted">
                  Cadence: <strong className="text-on-surface">{plan.frequency}</strong> · {plan.estimatedDurationHours}h
                </p>
                <p className="text-on-surface-muted inline-flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-secondary" />
                  Next Run: <strong className="text-on-surface tabular-nums">{plan.nextRunDate}</strong>
                </p>
                <p className="text-on-surface-muted">Assigned Crew: {team?.name}</p>
              </div>

              <div className="pt-3 border-t border-outline flex flex-wrap items-center justify-between gap-2 mt-auto">
                <Button size="sm" variant="secondary" onClick={() => togglePmPlanStatus(plan.id)}>
                  {plan.status === 'Active' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Resume
                    </>
                  )}
                </Button>
                <Button size="sm" variant="primary" onClick={() => handleRunNow(plan)}>
                  Generate WO Now
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Preventive Maintenance Plan">
        <form id="create-pm-form" onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Plan Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Quarterly UPS Battery Impedance Audit"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Target Equipment Asset *</span>
            <select
              value={assetId}
              onChange={(e) => {
                setAssetId(e.target.value);
                const found = assets.find((a) => a.id === e.target.value);
                if (found) setCustomerId(found.customerId);
              }}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.id})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Frequency</span>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as PreventiveMaintenancePlan['frequency'])}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Monthly">Monthly</option>
              <option value="Quarterly">Quarterly</option>
              <option value="Semi-Annual">Semi-Annual</option>
              <option value="Annual">Annual</option>
              <option value="500 Engine Hours">500 Engine Hours</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Next Run Date</span>
            <input
              type="text"
              value={nextRunDate}
              onChange={(e) => setNextRunDate(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Assigned Team</span>
            <select
              value={assignedTeamId}
              onChange={(e) => setAssignedTeamId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Est. Duration (hrs)</span>
            <input
              type="number"
              min={1}
              max={12}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-pm-form" variant="primary">
            Save PM Plan
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default PreventiveMaintenancePage;
