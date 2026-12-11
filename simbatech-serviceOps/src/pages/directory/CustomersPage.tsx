import React, {useMemo, useState} from 'react';
import {Building, Plus, Search} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, EmptyState, Modal, StatusBadge} from '../../components/ui/Primitives';

export const CustomersPage: React.FC = () => {
  const {hasPermission} = useAuth();
  const {customers, locations, assets, createCustomer, archiveCustomer} = useAppData();
  const {navigate} = useRouter();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Business' | 'Individual'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<{id: string; name: string} | null>(null);
  const [archiveError, setArchiveError] = useState('');

  const [name, setName] = useState('');
  const [type, setType] = useState<'Business' | 'Individual'>('Business');
  const [industry, setIndustry] = useState('Banking & Finance');
  const [primaryContact, setPrimaryContact] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [headOfficeAddress, setHeadOfficeAddress] = useState('');
  const [city, setCity] = useState('Addis Ababa');
  const [contractTier, setContractTier] = useState('Gold SLA (4-Hour Response)');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.primaryContact.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [customers, search, typeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    try {
      const created = await createCustomer({
        name,
        type,
        industry,
        primaryContact,
        phone,
        email,
        headOfficeAddress,
        city,
        contractTier,
        notes,
      });
      setCreateOpen(false);
      setName('');
      setPrimaryContact('');
      setPhone('');
      setEmail('');
      setHeadOfficeAddress('');
      setNotes('');
      navigate(`/customers/${created.id}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to create customer.');
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiveError('');
    try {
      await archiveCustomer(archiveTarget.id);
      setArchiveTarget(null);
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : 'Unable to archive customer.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Customers</h1>
          <p className="text-body-md text-on-surface-muted">
            Manage B2B enterprise accounts, residential customers, multi-branch service locations, and contracts.
          </p>
        </div>
        {hasPermission('customers', 'create') ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Customer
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
            placeholder="Search customer name, ID, contact, or city..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by customer type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | 'Business' | 'Individual')}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
        >
          <option value="all">All Customer Types</option>
          <option value="Business">Business (B2B)</option>
          <option value="Individual">Individual (B2C)</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Building className="w-5 h-5" />}
            title="No customers found"
            description="Refine your search or register a new customer account."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Customer ID</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Account Name</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Type</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Primary Contact</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Sites / Assets</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                  <th className="px-4 py-3 text-label-md text-on-surface text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filtered.map((cust) => {
                  const locCount = locations.filter((l) => l.customerId === cust.id).length;
                  const assetCount = assets.filter((a) => a.customerId === cust.id).length;
                  return (
                    <tr key={cust.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{cust.id}</td>
                      <td className="px-4 py-3">
                        <p className="text-label-md text-on-surface">{cust.name}</p>
                        <p className="text-body-sm text-on-surface-muted">
                          {cust.industry} · {cust.city}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
                          {cust.type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-body-sm text-on-surface">{cust.primaryContact}</p>
                        <p className="text-body-sm text-on-surface-muted">{cust.phone}</p>
                      </td>
                      <td className="px-4 py-3 text-body-sm text-on-surface tabular-nums">
                        {locCount} sites · {assetCount} assets
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={cust.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => navigate(`/customers/${cust.id}`)}>
                            Open Profile
                          </Button>
                          {hasPermission('customers', 'delete') ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setArchiveError('');
                                setArchiveTarget({id: cust.id, name: cust.name});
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
        onClose={() => setCreateOpen(false)}
        title="Add Customer Account"
        subtitle="Register a B2B organization or individual residential client."
      >
        <form id="create-customer-form" onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {createError ? (
            <div className="sm:col-span-2 p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
              {createError}
            </div>
          ) : null}
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Customer Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Zemen Bank S.C."
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Account Type</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'Business' | 'Individual')}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Business">Business</option>
              <option value="Individual">Individual</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Industry</span>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Primary Contact *</span>
            <input
              type="text"
              required
              value={primaryContact}
              onChange={(e) => setPrimaryContact(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Phone *</span>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Email *</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">City *</span>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Head Office Address *</span>
            <input
              type="text"
              required
              value={headOfficeAddress}
              onChange={(e) => setHeadOfficeAddress(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Contract Tier</span>
            <input
              type="text"
              value={contractTier}
              onChange={(e) => setContractTier(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-customer-form" variant="primary">
            Save Customer
          </Button>
        </div>
      </Modal>

      <Modal
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title="Archive Customer"
        subtitle={`Archive ${archiveTarget?.name ?? 'this customer'}? It will be removed from the active customer list.`}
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
            Archive Customer
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default CustomersPage;
