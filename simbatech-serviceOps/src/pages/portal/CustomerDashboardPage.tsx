import React, {useEffect, useMemo, useState} from 'react';
import {Calendar, CheckCircle2, Cpu, Inbox, Plus} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {PriorityLevel} from '../../types/domain';
import {Button, Card, KpiCard, Modal, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';

export const CustomerDashboardPage: React.FC = () => {
  const {currentUser} = useAuth();
  const {
    customers,
    locations,
    assets,
    serviceRequests,
    workOrders,
    technicians,
    createServiceRequest,
  } = useAppData();
  const {navigate} = useRouter();

  const custId = currentUser?.customerId ?? 'CUST-2026-0104';
  const customer = customers.find((c) => c.id === custId);
  const myLocations = useMemo(() => locations.filter((l) => l.customerId === custId), [locations, custId]);
  const myAssets = useMemo(() => assets.filter((a) => a.customerId === custId), [assets, custId]);
  const myRequests = useMemo(() => serviceRequests.filter((r) => r.customerId === custId), [serviceRequests, custId]);
  const myWorkOrders = useMemo(() => workOrders.filter((w) => w.customerId === custId), [workOrders, custId]);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [locationId, setLocationId] = useState(myLocations[0]?.id ?? '');
  const [assetId, setAssetId] = useState(myAssets[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Power Generation');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [preferredDate, setPreferredDate] = useState('06 Dec 2026');
  const [description, setDescription] = useState('');
  const [submittedBanner, setSubmittedBanner] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (myLocations.length > 0 && !myLocations.some((location) => location.id === locationId)) {
      setLocationId(myLocations[0].id);
    }
    if (assetId && !myAssets.some((asset) => asset.id === assetId)) {
      setAssetId(myAssets[0]?.id ?? '');
    }
  }, [myAssets, myLocations, assetId, locationId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    try {
      const created = await createServiceRequest({
        customerId: custId,
        locationId: locationId || myLocations[0]?.id || '',
        assetId: assetId || undefined,
        title,
        description,
        category,
        priority,
        preferredDate,
        source: 'Customer Portal',
      });
      setSubmitOpen(false);
      setTitle('');
      setDescription('');
      setSubmittedBanner(`Service Request ${created.id} submitted to Simbatech Dispatch.`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to submit service request.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-headline text-headline-lg text-on-surface">{customer?.name} Portal</h1>
            <span className="px-2 py-0.5 rounded-xs bg-accent-container text-on-accent-container text-label-sm">
              Phase 2
            </span>
          </div>
          <p className="text-body-md text-on-surface-muted">
            {customer?.contractTier} · Isolated customer view for {myLocations.length} branches and {myAssets.length} assets.
          </p>
        </div>
        <Button variant="primary" onClick={() => setSubmitOpen(true)}>
          <Plus className="w-4 h-4" />
          Submit Service Request
        </Button>
      </div>

      {submittedBanner ? (
        <div className="p-3.5 rounded-sm bg-success-container text-on-success-container text-body-sm flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {submittedBanner}
          </span>
          <button type="button" onClick={() => setSubmittedBanner('')} className="underline text-label-sm">
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="My Open Requests"
          value={myRequests.filter((r) => r.status !== 'Closed').length}
          tone="secondary"
          icon={<Inbox className="w-5 h-5" />}
          onClick={() => navigate('/portal/requests-equipment')}
        />
        <KpiCard
          label="Scheduled Technician Visits"
          value={myWorkOrders.filter((w) => !['Closed', 'Cancelled'].includes(w.status)).length}
          tone="warning"
          icon={<Calendar className="w-5 h-5" />}
          onClick={() => navigate('/portal/requests-equipment')}
        />
        <KpiCard
          label="Registered Equipment"
          value={myAssets.length}
          tone="success"
          icon={<Cpu className="w-5 h-5" />}
          onClick={() => navigate('/portal/requests-equipment')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">Active Service Visits</h2>
            <Button size="sm" variant="ghost" onClick={() => navigate('/portal/requests-equipment')}>
              View All
            </Button>
          </div>
          <div className="flex flex-col gap-3">
            {myWorkOrders.slice(0, 4).map((wo) => {
              const loc = myLocations.find((l) => l.id === wo.locationId);
              const tech = technicians.find((t) => t.id === wo.assignedTechId);
              return (
                <div
                  key={wo.id}
                  className="p-3.5 rounded-sm border border-outline bg-surface flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
                      <PriorityBadge priority={wo.priority} />
                    </div>
                    <p className="text-label-md text-on-surface mt-1">{wo.title}</p>
                    <p className="text-body-sm text-on-surface-muted">
                      {loc?.name} · {wo.scheduledDate} {wo.scheduledStart} · Tech: {tech?.name ?? 'Assigning'}
                    </p>
                  </div>
                  <StatusBadge status={wo.status} />
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">Recent Service Requests</h2>
            <Button size="sm" variant="ghost" onClick={() => navigate('/portal/reports-feedback')}>
              Reports & Sign-Off
            </Button>
          </div>
          <div className="flex flex-col gap-2.5">
            {myRequests.map((sr) => (
              <div key={sr.id} className="p-3 rounded-sm border border-outline bg-surface flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-mono-sm text-secondary">{sr.id}</span>
                  <p className="text-body-sm text-on-surface truncate">{sr.title}</p>
                </div>
                <StatusBadge status={sr.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Submit Service Request Modal */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit Service Request"
        subtitle={`Logged under ${customer?.name}`}
      >
        <form id="portal-sr-form" onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Branch / Service Location *</span>
            <select
              value={locationId}
              required
              onChange={(e) => setLocationId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="" disabled>Select a service location</option>
              {myLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Equipment Asset</span>
            <select
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="">General Facility Issue</option>
              {myAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Issue Summary *</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Backup generator oil pressure warning"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option>Power Generation</option>
              <option>HVAC & Cooling</option>
              <option>Power & UPS</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Urgency / Priority</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Critical">Critical (Outage)</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Preferred Visit Date</span>
            <input
              type="text"
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Detailed Symptoms *</span>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        {submitError ? (
          <div role="alert" className="mt-4 p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
            {submitError}
          </div>
        ) : null}
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setSubmitOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="portal-sr-form" variant="primary">
            Submit Request
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default CustomerDashboardPage;
