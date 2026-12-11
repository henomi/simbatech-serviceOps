import React, {useEffect, useState} from 'react';
import {ArrowLeft, MapPinPlus} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, Modal, PriorityBadge, StatusBadge, Tabs} from '../../components/ui/Primitives';
import {Asset, Customer, ServiceLocation, ServiceRequest, WorkOrder} from '../../types/domain';
import {
  getCustomer,
  getCustomerAssets,
  getCustomerServiceRequests,
  getCustomerWorkOrders,
} from '../../api/customers';
import {listLocations, mapBackendLocation} from '../../api/locations';

interface CustomerRelations {
  locations: ServiceLocation[];
  assets: Asset[];
  requests: ServiceRequest[];
  workOrders: WorkOrder[];
}

export const CustomerProfilePage: React.FC = () => {
  const {hasPermission, accessToken} = useAuth();
  const {customers, locations, assets, serviceRequests, workOrders, createServiceLocation} = useAppData();
  const {params, navigate} = useRouter();

  const [activeTab, setActiveTab] = useState('locations');
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [remoteCustomer, setRemoteCustomer] = useState<Customer | null>(null);
  const [remoteRelations, setRemoteRelations] = useState<CustomerRelations | null>(null);
  const [loadError, setLoadError] = useState('');

  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locCity, setLocCity] = useState('Addis Ababa');
  const [locGps, setLocGps] = useState('');
  const [locContact, setLocContact] = useState('');
  const [locPhone, setLocPhone] = useState('');
  const [locAccess, setLocAccess] = useState('');
  const localCustomer = customers.find((c) => c.id === params.id) ?? customers[0];
  const customer = remoteCustomer ?? localCustomer;

  useEffect(() => {
    if (!accessToken || !params.id) return;
    let active = true;
    setRemoteCustomer(null);
    setRemoteRelations(null);
    setLoadError('');
    Promise.all([
      getCustomer(accessToken, params.id),
      listLocations(accessToken, {customerId: params.id}),
      getCustomerAssets(accessToken, params.id),
      getCustomerServiceRequests(accessToken, params.id),
      getCustomerWorkOrders(accessToken, params.id),
    ])
      .then(([backendCustomer, locationResponse, assets, requests, workOrders]) => {
        if (!active) return;
        setRemoteCustomer({
          id: backendCustomer.id,
          orgId: backendCustomer.company_id,
          name: backendCustomer.name,
          type: backendCustomer.type,
          industry: backendCustomer.industry,
          primaryContact: backendCustomer.primary_contact,
          phone: backendCustomer.phone,
          email: backendCustomer.email,
          headOfficeAddress: backendCustomer.head_office_address,
          city: backendCustomer.city,
          contractTier: backendCustomer.contract_tier,
          status: backendCustomer.status,
          notes: backendCustomer.notes,
        });
        setRemoteRelations({
          locations: locationResponse.locations.map(mapBackendLocation),
          assets,
          requests,
          workOrders,
        });
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load customer details.');
      });
    return () => {
      active = false;
    };
  }, [accessToken, params.id]);

  if (!customer) {
    return (
      <div className="p-6">
        <p className="text-body-md text-on-surface-muted">Customer not found.</p>
      </div>
    );
  }

  const custLocations = remoteRelations?.locations ?? locations.filter((l) => l.customerId === customer.id);
  const custAssets = remoteRelations?.assets ?? assets.filter((a) => a.customerId === customer.id);
  const custRequests = remoteRelations?.requests ?? serviceRequests.filter((r) => r.customerId === customer.id);
  const custWorkOrders = remoteRelations?.workOrders ?? workOrders.filter((w) => w.customerId === customer.id);

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const location = await createServiceLocation({
        customerId: customer.id,
        name: locName,
        tag: 'Branch',
        address: locAddress,
        city: locCity,
        gps: locGps || '9.0200° N, 38.7500° E',
        contactPerson: locContact,
        contactPhone: locPhone,
        accessInstructions: locAccess || 'Check in at Main Security Desk.',
      });
      setRemoteRelations((prev) => (prev ? {...prev, locations: [...prev.locations, location]} : prev));
      setLocModalOpen(false);
      setLocName('');
      setLocAddress('');
      setLocGps('');
      setLocContact('');
      setLocPhone('');
      setLocAccess('');
      setActiveTab('locations');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to create service location.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      {loadError ? (
        <div className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {loadError}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate('/customers')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Customers
        </Button>
      </div>

      {/* Customer Profile Header */}
      <Card className="p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm text-on-surface-muted">{customer.id}</span>
            <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
              {customer.type}
            </span>
            <StatusBadge status={customer.status} />
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{customer.name}</h1>
          <p className="text-body-sm text-on-surface-muted">
            {customer.industry} · Primary Contact: {customer.primaryContact} ({customer.phone}) · {customer.city}
          </p>
        </div>

        {hasPermission('customers', 'edit') ? (
          <Button variant="primary" onClick={() => setLocModalOpen(true)}>
            <MapPinPlus className="w-4 h-4" />
            Add Service Location
          </Button>
        ) : null}
      </Card>

      {/* 7 Required Profile Tabs */}
      <Card className="overflow-hidden">
        <div className="px-5 pt-4">
          <Tabs
            activeId={activeTab}
            onChange={setActiveTab}
            tabs={[
              {id: 'overview', label: 'Overview'},
              {id: 'locations', label: 'Service Locations', count: custLocations.length},
              {id: 'assets', label: 'Assets', count: custAssets.length},
              {id: 'requests', label: 'Service Requests', count: custRequests.length},
              {id: 'workorders', label: 'Work Orders', count: custWorkOrders.length},
              {id: 'history', label: 'Service History'},
              {id: 'notes', label: 'Notes'},
            ]}
          />
        </div>

        <div className="p-5">
          {activeTab === 'overview' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <p className="text-label-sm text-on-surface-muted">Email</p>
                <p className="text-body-md text-on-surface mt-0.5">{customer.email}</p>
              </div>
              <div>
                <p className="text-label-sm text-on-surface-muted">Head Office Address</p>
                <p className="text-body-md text-on-surface mt-0.5">{customer.headOfficeAddress}</p>
              </div>
              <div>
                <p className="text-label-sm text-on-surface-muted">Contract Tier</p>
                <p className="text-body-md text-on-surface mt-0.5">{customer.contractTier}</p>
              </div>
            </div>
          ) : null}

          {activeTab === 'locations' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {custLocations.map((loc) => (
                <article
                  key={loc.id}
                  className="p-4 rounded-md border border-outline bg-surface flex flex-col gap-2.5 h-full"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-title text-title-md text-on-surface">{loc.name}</h3>
                    <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
                      {loc.tag}
                    </span>
                  </div>
                  <p className="text-body-sm text-on-surface">
                    {loc.address} · {loc.city}
                  </p>
                  <p className="font-mono text-mono-sm text-on-surface-muted">GPS: {loc.gps}</p>
                  <div className="pt-2 border-t border-outline flex flex-col gap-1 mt-auto">
                    <p className="text-label-md text-on-surface">
                      Contact: {loc.contactPerson} · {loc.contactPhone}
                    </p>
                    <p className="text-body-sm text-on-surface-muted">Access: {loc.accessInstructions}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {activeTab === 'assets' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {custAssets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => navigate(`/assets/${a.id}`)}
                  className="p-3.5 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-mono text-mono-sm text-secondary">{a.id}</p>
                    <p className="text-label-md text-on-surface">{a.name}</p>
                    <p className="text-body-sm text-on-surface-muted">SN: {a.serialNumber}</p>
                  </div>
                  <StatusBadge status={a.warrantyStatus} />
                </button>
              ))}
            </div>
          ) : null}

          {activeTab === 'requests' ? (
            <div className="flex flex-col gap-2.5">
              {custRequests.map((sr) => (
                <button
                  key={sr.id}
                  type="button"
                  onClick={() => navigate(`/service-requests/${sr.id}`)}
                  className="p-3 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-secondary">{sr.id}</span>
                    <p className="text-label-md text-on-surface">{sr.title}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={sr.priority} />
                    <StatusBadge status={sr.status} />
                  </div>
                </button>
              ))}
            </div>
          ) : null}

          {activeTab === 'workorders' ? (
            <div className="flex flex-col gap-2.5">
              {custWorkOrders.map((wo) => (
                <button
                  key={wo.id}
                  type="button"
                  onClick={() => navigate(`/work-orders/${wo.id}`)}
                  className="p-3 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
                    <p className="text-label-md text-on-surface">{wo.title}</p>
                  </div>
                  <StatusBadge status={wo.status} />
                </button>
              ))}
            </div>
          ) : null}

          {activeTab === 'history' ? (
            <p className="text-body-md text-on-surface">
              14 completed maintenance visits in 2026 across {custLocations.length} sites with 96.4% SLA attainment.
            </p>
          ) : null}

          {activeTab === 'notes' ? <p className="text-body-md text-on-surface">{customer.notes}</p> : null}
        </div>
      </Card>

      {/* Add Service Location Modal (All 7 Fields) */}
      <Modal
        open={locModalOpen}
        onClose={() => setLocModalOpen(false)}
        title="Add Service Location"
        subtitle={`Add a new branch or facility for ${customer.name}`}
      >
        <form id="add-loc-form" onSubmit={handleAddLocation} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="text-label-md text-on-surface">Location Name *</span>
            <input
              type="text"
              required
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="e.g. Piassa Main Branch"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="text-label-md text-on-surface">Address *</span>
            <input
              type="text"
              required
              value={locAddress}
              onChange={(e) => setLocAddress(e.target.value)}
              placeholder="Street, Sub-city, Woreda"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">City *</span>
            <input
              type="text"
              required
              value={locCity}
              onChange={(e) => setLocCity(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">GPS Coordinates (optional)</span>
            <input
              type="text"
              value={locGps}
              onChange={(e) => setLocGps(e.target.value)}
              placeholder="9.0300, 38.7400"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Contact Person *</span>
            <input
              type="text"
              required
              value={locContact}
              onChange={(e) => setLocContact(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Contact Phone *</span>
            <input
              type="tel"
              required
              value={locPhone}
              onChange={(e) => setLocPhone(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-2">
            <span className="text-label-md text-on-surface">Access Instructions</span>
            <textarea
              rows={2}
              value={locAccess}
              onChange={(e) => setLocAccess(e.target.value)}
              placeholder="Security gate, badge, or key pickup instructions..."
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setLocModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="add-loc-form" variant="primary">
            Save Location
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default CustomerProfilePage;
