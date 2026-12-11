import React, {useEffect, useMemo, useState} from 'react';
import {Cpu, Plus, Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, EmptyState, Modal, StatusBadge} from '../../components/ui/Primitives';

export const AssetsPage: React.FC = () => {
  const {hasPermission} = useAuth();
  const {assets, customers, locations, createAsset, archiveAsset} = useAppData();
  const {navigate} = useRouter();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [warrantyFilter, setWarrantyFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Power Generation');
  const [manufacturer, setManufacturer] = useState('Caterpillar');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [locationId, setLocationId] = useState('');
  const [warrantyExpiration, setWarrantyExpiration] = useState('31 Dec 2027');
  const [createError, setCreateError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<{id: string; name: string} | null>(null);
  const [archiveError, setArchiveError] = useState('');

  useEffect(() => {
    if (customers.length > 0 && !customers.some((customer) => customer.id === customerId)) {
      setCustomerId(customers[0].id);
      setLocationId('');
    }
  }, [customers, customerId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (warrantyFilter !== 'all' && a.warrantyStatus !== warrantyFilter) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === a.customerId)?.name.toLowerCase() ?? '';
      return (
        a.id.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q) ||
        cust.includes(q)
      );
    });
  }, [assets, customers, search, categoryFilter, warrantyFilter]);

  const customerLocs = useMemo(() => locations.filter((l) => l.customerId === customerId), [locations, customerId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    try {
      const created = await createAsset({
        customerId,
        locationId: locationId || customerLocs[0]?.id || '',
        name,
        category,
        manufacturer,
        model,
        serialNumber,
        status: 'Active',
        warrantyStatus: 'Under Warranty',
        installationDate: '04 Dec 2026',
        commissioningDate: '04 Dec 2026',
        warrantyExpiration,
      });
      setCreateOpen(false);
      setName('');
      setModel('');
      setSerialNumber('');
      navigate(`/assets/${created.id}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to register asset.');
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiveError('');
    try {
      await archiveAsset(archiveTarget.id);
      setArchiveTarget(null);
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : 'Unable to archive asset.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Equipment & Assets</h1>
          <p className="text-body-md text-on-surface-muted">
            Track serialized equipment, warranty status, QR asset tags, and lifetime maintenance records.
          </p>
        </div>
        {hasPermission('assets', 'create') ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" />
            Add Asset
          </Button>
        ) : null}
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search asset ID, name, serial #, or customer..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
        >
          <option value="all">All Categories</option>
          <option value="Power Generation">Power Generation</option>
          <option value="Power & UPS">Power & UPS</option>
          <option value="HVAC & Cooling">HVAC & Cooling</option>
          <option value="Industrial Refrigeration">Industrial Refrigeration</option>
          <option value="Medical Systems">Medical Systems</option>
        </select>
        <select
          aria-label="Filter by warranty status"
          value={warrantyFilter}
          onChange={(e) => setWarrantyFilter(e.target.value)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
        >
          <option value="all">All Warranty States</option>
          <option value="Under Warranty">Under Warranty</option>
          <option value="Expiring Soon">Expiring Soon</option>
          <option value="Expired">Expired</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Cpu className="w-5 h-5" />}
            title="No equipment assets match"
            description="Adjust filters or register a new piece of customer equipment."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Asset ID</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Equipment & Model</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Serial #</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Customer & Site</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Warranty</th>
                  <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((a) => {
                  const cust = customers.find((c) => c.id === a.customerId);
                  const loc = locations.find((l) => l.id === a.locationId);
                  return (
                    <tr key={a.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{a.id}</td>
                      <td className="px-4 py-3">
                        <p className="text-label-md text-on-surface">{a.name}</p>
                        <p className="text-body-sm text-on-surface-muted">
                          {a.manufacturer} · {a.model}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface">{a.serialNumber}</td>
                      <td className="px-4 py-3">
                        <p className="text-body-sm text-on-surface">{cust?.name}</p>
                        <p className="text-body-sm text-on-surface-muted">{loc?.name}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.warrantyStatus} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => navigate(`/assets/${a.id}`)}>
                            Open Profile
                          </Button>
                          {hasPermission('assets', 'delete') ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setArchiveError('');
                                setArchiveTarget({id: a.id, name: a.name});
                              }}
                            >
                              Archive
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateError('');
        }}
        title="Register Equipment Asset"
        subtitle="Link a new serialized machine to a customer service location."
      >
        <form id="create-asset-form" onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Asset Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Perkins 400kVA Standby Generator"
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
              <option>Power & UPS</option>
              <option>HVAC & Cooling</option>
              <option>Industrial Refrigeration</option>
              <option>Medical Systems</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Manufacturer *</span>
            <input
              type="text"
              required
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Model *</span>
            <input
              type="text"
              required
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Serial Number *</span>
            <input
              type="text"
              required
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Customer *</span>
            <select
              required
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setLocationId('');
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
            <span className="text-label-md text-on-surface">Location *</span>
            <select
              required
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
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Warranty Expiration</span>
            <input
              type="text"
              value={warrantyExpiration}
              onChange={(e) => setWarrantyExpiration(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-asset-form" variant="primary">
            Register Asset
          </Button>
        </div>
        {createError ? (
          <p role="alert" className="mt-3 text-body-sm text-danger">
            {createError}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title="Archive Asset"
        subtitle={`Archive ${archiveTarget?.name ?? 'this asset'}? It will be removed from active equipment lists.`}
      >
        {archiveError ? (
          <div className="mb-4 p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
            {archiveError}
          </div>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setArchiveTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleArchive()}>
            Archive Asset
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default AssetsPage;
