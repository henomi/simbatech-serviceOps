import React, {useEffect, useState} from 'react';
import {ArrowLeft, FileText, Wrench} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, Modal, StatusBadge, Tabs} from '../../components/ui/Primitives';
import {
  getAsset,
  getAssetHistory,
  getAssetServiceRequests,
  getAssetWorkOrders,
  mapBackendAsset,
  UpdateAssetInput,
} from '../../api/assets';
import {Asset as AssetType, AssetMaintenanceRecord, ServiceRequest, WorkOrder} from '../../types/domain';

export const AssetProfilePage: React.FC = () => {
  const {formatCurrency, hasPermission, accessToken} = useAuth();
  const {assets, customers, locations, workOrders, serviceReports, createWorkOrder, updateAsset, updateAssetStatus, archiveAsset} = useAppData();
  const {params, navigate} = useRouter();

  const [remoteAsset, setRemoteAsset] = useState<AssetType | null>(null);
  const [remoteHistory, setRemoteHistory] = useState<AssetMaintenanceRecord[] | null>(null);
  const [remoteWorkOrders, setRemoteWorkOrders] = useState<WorkOrder[] | null>(null);
  const [remoteServiceRequests, setRemoteServiceRequests] = useState<ServiceRequest[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<UpdateAssetInput>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('history');
  const asset = remoteAsset ?? assets.find((a) => a.id === params.id) ?? assets[0];

  const handleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!asset) return;
    setActionError('');
    setSavingEdit(true);
    try {
      const updated = await updateAsset(asset.id, editForm);
      setRemoteAsset(updated);
      setEditOpen(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update asset.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusChange = async (status: AssetType['status']) => {
    if (!asset) return;
    setActionError('');
    try {
      await updateAssetStatus(asset.id, status);
      setRemoteAsset((current) => current ? {...current, status} : current);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update asset status.');
    }
  };

  const handleArchive = async (): Promise<boolean> => {
    if (!asset) return false;
    setActionError('');
    try {
      await archiveAsset(asset.id);
      navigate('/assets');
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to archive asset.');
      return false;
    }
  };

  useEffect(() => {
    if (!accessToken || !params.id) return;
    let active = true;
    setRemoteAsset(null);
    setRemoteHistory(null);
    setRemoteWorkOrders(null);
    setRemoteServiceRequests(null);
    setLoadError('');
    Promise.all([
      getAsset(accessToken, params.id),
      getAssetHistory(accessToken, params.id),
      getAssetWorkOrders(accessToken, params.id),
      getAssetServiceRequests(accessToken, params.id),
    ])
      .then(([backendAsset, history, assetOrders, requests]) => {
        if (!active) return;
        const mapped = mapBackendAsset(backendAsset);
        mapped.maintenanceHistory = history;
        setRemoteAsset(mapped);
        setRemoteHistory(history);
        setRemoteWorkOrders(assetOrders);
        setRemoteServiceRequests(requests);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load asset details.');
      });
    return () => {
      active = false;
    };
  }, [accessToken, params.id]);

  if (!asset) {
    return (
      <div className="p-6">
        <p className="text-body-md text-on-surface-muted">Asset not found.</p>
      </div>
    );
  }

  const customer = customers.find((c) => c.id === asset.customerId);
  const location = locations.find((l) => l.id === asset.locationId);
  const assetWorkOrders = remoteWorkOrders ?? workOrders.filter((w) => w.assetId === asset.id);
  const assetHistory = remoteHistory ?? asset.maintenanceHistory;
  const assetRequests = remoteServiceRequests ?? [];
  const assetReports = serviceReports.filter((r) => r.assetId === asset.id);

  const handleQuickCreateWo = async () => {
    setActionError('');
    try {
      const wo = await createWorkOrder({
        title: `${asset.name} Preventive / Diagnostic Check`,
        description: `Scheduled inspection for ${asset.name} (SN: ${asset.serialNumber}).`,
        type: 'Inspection',
        category: asset.category,
        customerId: asset.customerId,
        locationId: asset.locationId,
        assetId: asset.id,
        priority: 'Medium',
        scheduledDate: '2026-12-06',
        scheduledStart: '10:00',
        estimatedDurationHours: 2,
      });
      navigate(`/work-orders/${wo.id}`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to create work order.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      {loadError ? (
        <div role="alert" className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {loadError}
        </div>
      ) : null}
      {actionError ? (
        <div role="alert" className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {actionError}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate('/assets')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Assets
        </Button>
      </div>

      {/* Asset Header + QR Tag */}
      <Card className="p-5 flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm text-secondary">{asset.id}</span>
            <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
              {asset.category}
            </span>
            <StatusBadge status={asset.status} />
            <StatusBadge status={asset.warrantyStatus} />
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{asset.name}</h1>
          <p className="text-body-sm text-on-surface-muted">
            {asset.manufacturer} · Model <span className="font-mono text-on-surface">{asset.model}</span> · SN{' '}
            <span className="font-mono text-on-surface">{asset.serialNumber}</span> · Installed at{' '}
            {customer?.name} ({location?.name})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div
            className="flex items-center gap-2.5 p-2 rounded-sm border border-outline bg-surface"
            aria-label="Asset QR code tag"
          >
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" className="text-on-surface shrink-0" aria-hidden="true">
              <rect x="2" y="2" width="7" height="7" stroke="currentColor" strokeWidth="2" />
              <rect x="4.5" y="4.5" width="2" height="2" fill="currentColor" />
              <rect x="15" y="2" width="7" height="7" stroke="currentColor" strokeWidth="2" />
              <rect x="17.5" y="4.5" width="2" height="2" fill="currentColor" />
              <rect x="2" y="15" width="7" height="7" stroke="currentColor" strokeWidth="2" />
              <rect x="4.5" y="17.5" width="2" height="2" fill="currentColor" />
              <path d="M12 3v4M12 11v2M11 15h4M16 12h6M15 19h3M20 16v6" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
            </svg>
            <div className="flex flex-col">
              <span className="text-label-sm font-label text-on-surface">Asset QR Tag</span>
              <span className="font-mono text-mono-sm text-on-surface-muted">{asset.id}</span>
            </div>
          </div>

          {hasPermission('work_orders', 'create') ? (
            <Button variant="primary" onClick={handleQuickCreateWo}>
              <Wrench className="w-4 h-4" />
              Create Work Order
            </Button>
          ) : null}
          {hasPermission('assets', 'edit') ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setActionError('');
                  setEditForm({
                    name: asset.name,
                    category: asset.category,
                    manufacturer: asset.manufacturer,
                    model: asset.model,
                    serialNumber: asset.serialNumber,
                    locationId: asset.locationId,
                    warrantyStatus: asset.warrantyStatus,
                    installationDate: asset.installationDate,
                    commissioningDate: asset.commissioningDate,
                    warrantyExpiration: asset.warrantyExpiration,
                  });
                  setEditOpen(true);
                }}
              >
                Edit Asset
              </Button>
              <select
                aria-label="Asset status"
                value={asset.status}
                onChange={(event) => void handleStatusChange(event.target.value as AssetType['status'])}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
              >
                <option value="Active">Active</option>
                <option value="Under Maintenance">Under Maintenance</option>
                <option value="Decommissioned">Decommissioned</option>
              </select>
            </>
          ) : null}
          {hasPermission('assets', 'delete') ? (
            <Button variant="danger" onClick={() => setArchiveOpen(true)}>
              Archive Asset
            </Button>
          ) : null}
        </div>
      </Card>

      {/* 5 Required Tabs */}
      <Card className="overflow-hidden">
        <div className="px-5 pt-4">
          <Tabs
            activeId={activeTab}
            onChange={setActiveTab}
            tabs={[
              {id: 'overview', label: 'Overview'},
              {id: 'history', label: 'Maintenance History', count: assetHistory.length},
              {id: 'workorders', label: 'Work Orders', count: assetWorkOrders.length},
              {id: 'requests', label: 'Service Requests', count: assetRequests.length},
              {id: 'reports', label: 'Service Reports', count: assetReports.length},
              {id: 'documents', label: 'Documents', count: asset.documents.length},
            ]}
          />
        </div>

        {activeTab === 'overview' ? (
          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <p className="text-label-sm text-on-surface-muted">Customer</p>
              <p className="text-body-md text-on-surface font-medium mt-0.5">{customer?.name}</p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Service Location</p>
              <p className="text-body-md text-on-surface mt-0.5">
                {location?.name}, {location?.city}
              </p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Asset Status</p>
              <p className="text-body-md text-on-surface mt-0.5">{asset.status}</p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Installation Date</p>
              <p className="text-body-md text-on-surface tabular-nums mt-0.5">{asset.installationDate}</p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Commissioning Date</p>
              <p className="text-body-md text-on-surface tabular-nums mt-0.5">{asset.commissioningDate}</p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Warranty Expiration</p>
              <p className="text-body-md text-on-surface tabular-nums mt-0.5">
                {asset.warrantyExpiration} ({asset.warrantyStatus})
              </p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Manufacturer & Model</p>
              <p className="text-body-md text-on-surface mt-0.5">
                {asset.manufacturer} · {asset.model}
              </p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Serial Number</p>
              <p className="font-mono text-mono-sm text-on-surface mt-0.5">{asset.serialNumber}</p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-muted">Attached Manuals</p>
              <p className="text-body-md text-on-surface mt-0.5">{asset.documents.length} file(s)</p>
            </div>
          </div>
        ) : null}

        {activeTab === 'history' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-3 py-3 text-label-md text-on-surface">Work Order</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Date</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Type</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Technician</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Reported Problem</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Work Performed</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Parts Used</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Result</th>
                  <th className="px-3 py-3 text-label-md text-on-surface text-right">Cost</th>
                  <th className="px-3 py-3 text-label-md text-on-surface">Next Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {assetHistory.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-6 text-body-sm text-on-surface-muted">
                      No historical maintenance records archived yet.
                    </td>
                  </tr>
                ) : (
                  assetHistory.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-3 py-3 font-mono text-mono-sm text-secondary">{row.workOrderId}</td>
                      <td className="px-3 py-3 text-body-sm text-on-surface tabular-nums">{row.date}</td>
                      <td className="px-3 py-3">
                        <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
                          {row.type}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-body-sm text-on-surface">{row.technicianName}</td>
                      <td className="px-3 py-3 text-body-sm text-on-surface-muted">{row.reportedProblem}</td>
                      <td className="px-3 py-3 text-body-sm text-on-surface">{row.workPerformed}</td>
                      <td className="px-3 py-3 text-body-sm text-on-surface-muted">{row.partsUsed}</td>
                      <td className="px-3 py-3">
                        <StatusBadge status={row.result} />
                      </td>
                      <td className="px-3 py-3 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                        {formatCurrency(row.costEtb)}
                      </td>
                      <td className="px-3 py-3 text-body-sm text-on-surface tabular-nums">{row.nextDue}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : null}

        {activeTab === 'workorders' ? (
          <div className="p-5 flex flex-col gap-2.5">
            {assetWorkOrders.map((wo) => (
              <button
                key={wo.id}
                type="button"
                onClick={() => navigate(`/work-orders/${wo.id}`)}
                className="p-3 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex items-center justify-between gap-3"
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

        {activeTab === 'requests' ? (
          <div className="p-5 flex flex-col gap-2.5">
            {assetRequests.length === 0 ? (
              <p className="text-body-sm text-on-surface-muted">No service requests linked yet.</p>
            ) : (
              assetRequests.map((request) => (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => navigate(`/service-requests/${request.id}`)}
                  className="p-3 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-secondary">{request.id}</span>
                    <p className="text-label-md text-on-surface">{request.title}</p>
                  </div>
                  <StatusBadge status={request.status} />
                </button>
              ))
            )}
          </div>
        ) : null}

        {activeTab === 'reports' ? (
          <div className="p-5 flex flex-col gap-2.5">
            {assetReports.length === 0 ? (
              <p className="text-body-sm text-on-surface-muted">No service reports linked yet.</p>
            ) : (
              assetReports.map((rpt) => (
                <button
                  key={rpt.id}
                  type="button"
                  onClick={() => navigate(`/service-reports/${rpt.id}`)}
                  className="p-3 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-secondary">{rpt.id}</span>
                    <p className="text-body-sm text-on-surface">{rpt.workPerformed}</p>
                  </div>
                  <StatusBadge status={rpt.status} />
                </button>
              ))
            )}
          </div>
        ) : null}

        {activeTab === 'documents' ? (
          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {asset.documents.map((doc) => (
              <div
                key={doc.name}
                className="p-4 rounded-sm border border-outline bg-surface flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-label-md text-on-surface">{doc.name}</p>
                  <p className="text-body-sm text-on-surface-muted">{doc.meta}</p>
                </div>
                <FileText className="w-4 h-4 text-secondary shrink-0" />
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Asset"
        subtitle="Update equipment details and service location."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleUpdate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {([
            ['name', 'Asset name'],
            ['category', 'Category'],
            ['manufacturer', 'Manufacturer'],
            ['model', 'Model'],
            ['serialNumber', 'Serial number'],
            ['installationDate', 'Installation date'],
            ['commissioningDate', 'Commissioning date'],
            ['warrantyExpiration', 'Warranty expiration'],
          ] as const).map(([field, label]) => (
            <label key={field} className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">{label}</span>
              <input
                required
                value={editForm[field] ?? ''}
                onChange={(event) => setEditForm((current) => ({...current, [field]: event.target.value}))}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
          ))}
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Service location</span>
            <select
              required
              value={editForm.locationId ?? ''}
              onChange={(event) => setEditForm((current) => ({...current, locationId: event.target.value}))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {locations.filter((item) => item.customerId === asset.customerId).map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Warranty status</span>
            <select
              value={editForm.warrantyStatus ?? asset.warrantyStatus}
              onChange={(event) =>
                setEditForm((current) => ({
                  ...current,
                  warrantyStatus: event.target.value as AssetType['warrantyStatus'],
                }))
              }
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Under Warranty">Under Warranty</option>
              <option value="Expiring Soon">Expiring Soon</option>
              <option value="Expired">Expired</option>
            </select>
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingEdit}>
              {savingEdit ? 'Saving…' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archive Asset"
        subtitle={`Archive ${asset.name}? It will be removed from active equipment lists.`}
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setArchiveOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              void handleArchive().then((archived) => {
                if (archived) setArchiveOpen(false);
              });
            }}
          >
            Archive Asset
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default AssetProfilePage;
