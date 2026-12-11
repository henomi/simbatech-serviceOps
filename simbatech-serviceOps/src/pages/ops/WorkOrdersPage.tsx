import React, {useMemo, useState} from 'react';
import {ClipboardList, Download, Plus, Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {PriorityLevel, WorkOrderStatus, WorkOrderType} from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  Pagination,
  PriorityBadge,
  StatusBadge,
} from '../../components/ui/Primitives';

export const WorkOrdersPage: React.FC = () => {
  const {hasPermission} = useAuth();
  const {workOrders, customers, locations, assets, technicians, createWorkOrder} = useAppData();
  const {navigate} = useRouter();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | WorkOrderType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkOrderStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<WorkOrderType>('Corrective');
  const [category, setCategory] = useState('Power Generation');
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [locationId, setLocationId] = useState('');
  const [assetId, setAssetId] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [scheduledDate, setScheduledDate] = useState('2026-12-05');
  const [scheduledStart, setScheduledStart] = useState('09:00');
  const [duration, setDuration] = useState(2);
  const [assignedTechId, setAssignedTechId] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workOrders.filter((wo) => {
      if (typeFilter !== 'all' && wo.type !== typeFilter) return false;
      if (statusFilter !== 'all' && wo.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && wo.priority !== priorityFilter) return false;
      if (dateFilter && wo.scheduledDate !== dateFilter) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === wo.customerId)?.name.toLowerCase() ?? '';
      const tech = technicians.find((t) => t.id === wo.assignedTechId)?.name.toLowerCase() ?? '';
      const asset = assets.find((a) => a.id === wo.assetId)?.name.toLowerCase() ?? '';
      return (
        wo.id.toLowerCase().includes(q) ||
        wo.title.toLowerCase().includes(q) ||
        cust.includes(q) ||
        tech.includes(q) ||
        asset.includes(q)
      );
    });
  }, [workOrders, customers, technicians, assets, search, typeFilter, statusFilter, priorityFilter, dateFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const customerLocs = useMemo(() => locations.filter((l) => l.customerId === customerId), [locations, customerId]);
  const customerAssets = useMemo(() => assets.filter((a) => a.customerId === customerId), [assets, customerId]);

  const exportCsv = () => {
    const header = ['WorkOrderID', 'Type', 'Customer', 'Priority', 'ScheduledDate', 'Status'];
    const rows = filtered.map((wo) => [
      wo.id,
      wo.type,
      `"${customers.find((c) => c.id === wo.customerId)?.name ?? ''}"`,
      wo.priority,
      `${wo.scheduledDate} ${wo.scheduledStart}`,
      wo.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'simbatech-work-orders.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    try {
      const created = await createWorkOrder({
        title,
        description,
        type,
        category,
        customerId,
        locationId: locationId || customerLocs[0]?.id || 'LOC-01',
        assetId: assetId || undefined,
        priority,
        scheduledDate,
        scheduledStart,
        estimatedDurationHours: duration,
        assignedTechId: assignedTechId || undefined,
      });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      navigate(`/work-orders/${created.id}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to create work order.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Work Orders</h1>
          <p className="text-body-md text-on-surface-muted">
            Schedule, assign, execute, and approve field maintenance jobs across all service categories.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={exportCsv}>
            <Download className="w-4 h-4" aria-hidden="true" />
            Export CSV
          </Button>
          {hasPermission('work_orders', 'create') ? (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create Work Order
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search WO #, customer, asset, or technician..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by type"
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as 'all' | WorkOrderType);
            setPage(1);
          }}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All Types</option>
          <option value="Corrective">Corrective</option>
          <option value="Preventive">Preventive</option>
          <option value="Installation">Installation</option>
          <option value="Inspection">Inspection</option>
          <option value="Emergency">Emergency</option>
          <option value="General">General</option>
          <option value="Warranty">Warranty</option>
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | WorkOrderStatus);
            setPage(1);
          }}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Open">Open</option>
          <option value="Scheduled">Scheduled</option>
          <option value="Assigned">Assigned</option>
          <option value="Accepted">Accepted</option>
          <option value="In Progress">In Progress</option>
          <option value="On Hold">On Hold</option>
          <option value="Completed">Completed</option>
          <option value="Under Review">Under Review</option>
          <option value="Approved">Approved</option>
          <option value="Closed">Closed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as 'all' | PriorityLevel);
            setPage(1);
          }}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
        >
          <option value="all">All Priorities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <input
          type="date"
          aria-label="Filter by scheduled date"
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
          className="py-1.5 px-3 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
        />
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {paged.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="w-5 h-5" />}
            title="No work orders match your filters"
            description="Clear filters or create a new work order to assign field crews."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Work Order #</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Type</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Customer & Site</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Asset</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Technician</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Priority</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Scheduled</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface">Status</th>
                  <th className="px-3.5 py-3 text-label-md text-on-surface text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {paged.map((wo) => {
                  const cust = customers.find((c) => c.id === wo.customerId);
                  const loc = locations.find((l) => l.id === wo.locationId);
                  const asset = assets.find((a) => a.id === wo.assetId);
                  const tech = technicians.find((t) => t.id === wo.assignedTechId);
                  return (
                    <tr key={wo.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-3.5 py-3 font-mono text-mono-sm text-secondary">{wo.id}</td>
                      <td className="px-3.5 py-3 text-body-sm text-on-surface">{wo.type}</td>
                      <td className="px-3.5 py-3">
                        <p className="text-body-sm text-on-surface font-medium">{cust?.name}</p>
                        <p className="text-body-sm text-on-surface-muted">{loc?.name}</p>
                      </td>
                      <td className="px-3.5 py-3 text-body-sm text-on-surface">{asset?.name ?? 'General Site'}</td>
                      <td className="px-3.5 py-3 text-body-sm text-on-surface">
                        {tech ? tech.name : <span className="text-on-surface-muted italic">Unassigned</span>}
                      </td>
                      <td className="px-3.5 py-3">
                        <PriorityBadge priority={wo.priority} />
                      </td>
                      <td className="px-3.5 py-3 text-body-sm text-on-surface tabular-nums">
                        {wo.scheduledDate}, {wo.scheduledStart}
                      </td>
                      <td className="px-3.5 py-3">
                        <StatusBadge status={wo.status} />
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <Button
                          size="sm"
                          variant={wo.status === 'Under Review' ? 'primary' : 'secondary'}
                          onClick={() => navigate(`/work-orders/${wo.id}`)}
                        >
                          {wo.status === 'Under Review' ? 'Review' : 'Open'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
      </Card>

      {/* Create Work Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Work Order"
        subtitle="Create a direct field work order or schedule preventive/corrective maintenance."
        maxWidth="max-w-xl"
      >
        {createError ? (
          <div role="alert" className="mb-3 p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
            {createError}
          </div>
        ) : null}
        <form id="create-wo-form" onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Work Order Title *</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Inspect ATS Transfer Switch & Battery Charger"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Type</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as WorkOrderType)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Corrective">Corrective</option>
              <option value="Preventive">Preventive</option>
              <option value="Installation">Installation</option>
              <option value="Inspection">Inspection</option>
              <option value="Emergency">Emergency</option>
              <option value="General">General</option>
              <option value="Warranty">Warranty</option>
            </select>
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
            <span className="text-label-md text-on-surface">Customer *</span>
            <select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setLocationId('');
                setAssetId('');
              }}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Location</span>
            <select
              value={locationId || customerLocs[0]?.id || ''}
              onChange={(e) => setLocationId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {customerLocs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Asset</span>
            <select
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="">Unspecified Asset</option>
              {customerAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option>Power Generation</option>
              <option>Power & UPS</option>
              <option>HVAC & Cooling</option>
              <option>Industrial Refrigeration</option>
              <option>Medical Systems</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Scheduled Date</span>
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Start Time</span>
            <input
              type="time"
              value={scheduledStart}
              onChange={(e) => setScheduledStart(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Duration (hrs)</span>
            <input
              type="number"
              min={0.5}
              max={12}
              step={0.5}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Assign Technician (optional)</span>
            <select
              value={assignedTechId}
              onChange={(e) => setAssignedTechId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="">Leave Open for Dispatch</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.availability})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Scope & Instructions *</span>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-wo-form" variant="primary">
            Create Work Order
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default WorkOrdersPage;
