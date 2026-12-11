import React, {useEffect, useMemo, useState} from 'react';
import {Inbox, Plus, Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {PriorityLevel, ServiceRequestStatus} from '../../types/domain';
import {Button, Card, EmptyState, Modal, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';

export const ServiceRequestsPage: React.FC = () => {
  const {hasPermission} = useAuth();
  const {serviceRequests, customers, locations, assets, createServiceRequest} = useAppData();
  const {navigate} = useRouter();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ServiceRequestStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');

  const [formCustomerId, setFormCustomerId] = useState(customers[0]?.id ?? '');
  const [formLocationId, setFormLocationId] = useState('');
  const [formAssetId, setFormAssetId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState('Power Generation');
  const [formPriority, setFormPriority] = useState<PriorityLevel>('High');
  const [formPreferredDate, setFormPreferredDate] = useState('06 Dec 2026');

  useEffect(() => {
    if (customers.length > 0 && !customers.some((customer) => customer.id === formCustomerId)) {
      setFormCustomerId(customers[0].id);
      setFormLocationId('');
      setFormAssetId('');
    }
  }, [customers, formCustomerId]);

  const customerLocations = useMemo(
    () => locations.filter((l) => l.customerId === formCustomerId),
    [locations, formCustomerId],
  );
  const customerAssets = useMemo(
    () => assets.filter((a) => a.customerId === formCustomerId),
    [assets, formCustomerId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return serviceRequests.filter((sr) => {
      if (statusFilter !== 'all' && sr.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && sr.priority !== priorityFilter) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === sr.customerId)?.name.toLowerCase() ?? '';
      return (
        sr.id.toLowerCase().includes(q) ||
        sr.title.toLowerCase().includes(q) ||
        cust.includes(q) ||
        sr.category.toLowerCase().includes(q)
      );
    });
  }, [serviceRequests, customers, search, statusFilter, priorityFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    try {
      const created = await createServiceRequest({
        customerId: formCustomerId,
        locationId: formLocationId || customerLocations[0]?.id || '',
        assetId: formAssetId || undefined,
        title: formTitle,
        description: formDescription,
        category: formCategory,
        priority: formPriority,
        preferredDate: formPreferredDate,
        source: 'Dispatcher Intake',
      });
      setCreateOpen(false);
      setFormTitle('');
      setFormDescription('');
      navigate(`/service-requests/${created.id}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to create service request.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Service Requests</h1>
          <p className="text-body-md text-on-surface-muted">
            Triage customer-reported equipment issues and convert validated requests into field work orders.
          </p>
        </div>
        {hasPermission('service_requests', 'create') ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            New Service Request
          </Button>
        ) : null}
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SR #, customer, issue title..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ServiceRequestStatus)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="New">New</option>
          <option value="Under Review">Under Review</option>
          <option value="Accepted">Accepted</option>
          <option value="Needs Info">Needs Info</option>
          <option value="Converted to WO">Converted to WO</option>
          <option value="Rejected">Rejected</option>
          <option value="Closed">Closed</option>
        </select>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityLevel)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All Priorities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Inbox className="w-5 h-5" />}
            title="No matching service requests"
            description="Adjust your search query or filters to view service intake records."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Request #</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Issue Title</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Customer & Site</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Priority</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Submitted</th>
                  <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((sr) => {
                  const cust = customers.find((c) => c.id === sr.customerId);
                  const loc = locations.find((l) => l.id === sr.locationId);
                  return (
                    <tr key={sr.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{sr.id}</td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="text-label-md text-on-surface truncate">{sr.title}</p>
                        <p className="text-body-sm text-on-surface-muted">{sr.category}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-body-sm text-on-surface">{cust?.name}</p>
                        <p className="text-body-sm text-on-surface-muted">{loc?.name}</p>
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={sr.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={sr.status} />
                          {sr.linkedWorkOrderId ? (
                            <span className="font-mono text-mono-sm text-secondary">{sr.linkedWorkOrderId}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-body-sm text-on-surface-muted tabular-nums">
                        {sr.submittedAt}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => navigate(`/service-requests/${sr.id}`)}
                        >
                          Review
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

      {/* Create Service Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateError('');
        }}
        title="Create Service Request"
        subtitle="Log a customer issue for triage and work order conversion."
      >
        <form id="create-sr-form" onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Customer *</span>
            <select
              value={formCustomerId}
              onChange={(e) => {
                setFormCustomerId(e.target.value);
                setFormLocationId('');
                setFormAssetId('');
              }}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Service Location *</span>
            <select
              required
              value={formLocationId || customerLocations[0]?.id || ''}
              onChange={(e) => setFormLocationId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            >
              <option value="" disabled>Select a service location</option>
              {customerLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Affected Asset</span>
            <select
              value={formAssetId}
              onChange={(e) => setFormAssetId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            >
              <option value="">General / Unspecified</option>
              {customerAssets.map((a) => (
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
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g. Generator coolant temperature alarm"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Category</span>
            <select
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            >
              <option>Power Generation</option>
              <option>Power & UPS</option>
              <option>HVAC & Cooling</option>
              <option>Industrial Refrigeration</option>
              <option>Medical Systems</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Priority</span>
            <select
              value={formPriority}
              onChange={(e) => setFormPriority(e.target.value as PriorityLevel)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Preferred Service Date</span>
            <input
              type="text"
              value={formPreferredDate}
              onChange={(e) => setFormPreferredDate(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Problem Description *</span>
            <textarea
              required
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Describe symptoms, error codes, and access notes..."
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </label>
        </form>
        {createError ? (
          <div role="alert" className="mt-4 p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
            {createError}
          </div>
        ) : null}
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-sr-form" variant="primary">
            Submit Service Request
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default ServiceRequestsPage;
