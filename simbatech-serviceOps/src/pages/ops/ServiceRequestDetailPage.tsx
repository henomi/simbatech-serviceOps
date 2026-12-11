import React, {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRightCircle, Building2, Check, Cpu, MapPin, XCircle} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {PriorityLevel, ServiceRequest, ServiceRequestStatus, WorkOrderType} from '../../types/domain';
import {
  getServiceRequest,
  getServiceRequestHistory,
  mapBackendServiceRequest,
  mapBackendServiceRequestEvent,
} from '../../api/serviceRequests';
import {
  ActivityTimeline,
  Button,
  Card,
  Modal,
  PriorityBadge,
  StatusBadge,
} from '../../components/ui/Primitives';

export const ServiceRequestDetailPage: React.FC = () => {
  const {hasPermission, accessToken} = useAuth();
  const {
    serviceRequests,
    customers,
    locations,
    assets,
    teams,
    workOrders,
    updateServiceRequestStatus,
    updateServiceRequest,
    archiveServiceRequest,
    convertRequestToWorkOrder,
  } = useAppData();
  const {params, navigate} = useRouter();

  const [remoteRequest, setRemoteRequest] = useState<ServiceRequest | null>(null);
  const [remoteLoading, setRemoteLoading] = useState(Boolean(accessToken && params.id));
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPriority, setEditPriority] = useState<PriorityLevel>('Medium');
  const [editPreferredDate, setEditPreferredDate] = useState('');
  const [remoteHistory, setRemoteHistory] = useState<ReturnType<typeof mapBackendServiceRequestEvent>[] | null>(null);
  const sr = remoteRequest ?? serviceRequests.find((r) => r.id === params.id);
  const [woType, setWoType] = useState<WorkOrderType>(sr?.priority === 'Critical' ? 'Emergency' : 'Corrective');
  const [woDate, setWoDate] = useState('2026-12-05');
  const [woStart, setWoStart] = useState('09:30');
  const [selectedTeamId, setSelectedTeamId] = useState(sr?.assignedTeamId ?? teams[0]?.id ?? '');

  useEffect(() => {
    if (!accessToken || !params.id) {
      setRemoteLoading(false);
      return;
    }
    let active = true;
    setRemoteLoading(true);
    setRemoteRequest(null);
    setRemoteHistory(null);
    getServiceRequest(accessToken, params.id)
      .then((request) => {
        if (active) setRemoteRequest(mapBackendServiceRequest(request));
      })
      .catch((error: unknown) => {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to load service request.');
      })
      .finally(() => {
        if (active) setRemoteLoading(false);
      });
    getServiceRequestHistory(accessToken, params.id)
      .then((events) => {
        if (active) setRemoteHistory(events.map(mapBackendServiceRequestEvent));
      })
      .catch((error: unknown) => {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to load request history.');
      });
    return () => {
      active = false;
    };
  }, [accessToken, params.id]);

  if (!sr) {
    return (
      <div className="p-6">
        <p className="text-body-md text-on-surface-muted">
          {remoteLoading ? 'Loading service request…' : 'Service request not found.'}
        </p>
      </div>
    );
  }

  const customer = customers.find((c) => c.id === sr.customerId);
  const location = locations.find((l) => l.id === sr.locationId);
  const asset = assets.find((a) => a.id === sr.assetId);
  const linkedWorkOrder = workOrders.find((workOrder) => workOrder.id === sr.linkedWorkOrderId);

  const canApprove = hasPermission('service_requests', 'approve');
  const canCreateWo = hasPermission('work_orders', 'create');

  const handleStatusUpdate = async (
    status: ServiceRequestStatus,
    note?: string,
    assignedTeamId?: string,
  ): Promise<boolean> => {
    setActionError('');
    try {
      const updated = await updateServiceRequestStatus(sr.id, status, note, assignedTeamId);
      setRemoteRequest(updated);
      setRemoteHistory(updated.timeline);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update service request.');
      return false;
    }
  };

  const handleConvert = async () => {
    setActionError('');
    try {
      const wo = await convertRequestToWorkOrder(sr.id, {
        type: woType,
        scheduledDate: woDate,
        scheduledStart: woStart,
      });
      setConvertModalOpen(false);
      if (wo) navigate(`/work-orders/${wo.id}`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to convert service request.');
    }
  };

  const handleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setActionError('');
    try {
      const updated = await updateServiceRequest(sr.id, {
        title: editTitle,
        description: editDescription,
        category: editCategory,
        priority: editPriority,
        preferredDate: editPreferredDate,
      });
      setRemoteRequest(updated);
      setEditModalOpen(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update service request.');
    }
  };

  const handleArchive = async () => {
    setActionError('');
    try {
      await archiveServiceRequest(sr.id);
      navigate('/service-requests');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to cancel service request.');
    }
  };
  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate('/service-requests')}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Service Requests
        </Button>
        {linkedWorkOrder ? (
          <Button size="sm" variant="secondary" onClick={() => navigate(`/work-orders/${sr.linkedWorkOrderId}`)}>
            Open Linked Work Order ({sr.linkedWorkOrderId})
          </Button>
        ) : sr.linkedWorkOrderId ? (
          <span className="font-mono text-mono-sm text-secondary">
            Converted to Work Order {sr.linkedWorkOrderId}
          </span>
        ) : null}
      </div>

      {/* Header Card */}
      <Card className="p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm text-secondary">{sr.id}</span>
            <PriorityBadge priority={sr.priority} />
            <StatusBadge status={sr.status} />
            <span className="px-2 py-0.5 rounded-xs bg-surface-subtle text-on-surface text-label-sm">
              {sr.source}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{sr.title}</h1>
          <p className="text-body-sm text-on-surface-muted">
            Submitted by {sr.submittedBy} on {sr.submittedAt} · Preferred Date: {sr.preferredDate}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canApprove && sr.status !== 'Converted to WO' && sr.status !== 'Rejected' ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void handleStatusUpdate('Accepted', 'Validated by intake desk', selectedTeamId)}
              >
                <Check className="w-4 h-4 text-success" />
                Accept
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void handleStatusUpdate('Needs Info', 'Requested additional site details')}
              >
                Request Info
              </Button>
              <Button size="sm" variant="danger" onClick={() => setRejectModalOpen(true)}>
                <XCircle className="w-4 h-4" />
                Reject
              </Button>
            </>
          ) : null}

          {canCreateWo && !sr.linkedWorkOrderId && !['Rejected', 'Closed'].includes(sr.status) ? (
            <Button variant="primary" onClick={() => setConvertModalOpen(true)}>
              <ArrowRightCircle className="w-4 h-4" />
              Convert to Work Order
            </Button>
          ) : null}
          {hasPermission('service_requests', 'edit') &&
          !['Converted to WO', 'Rejected', 'Closed'].includes(sr.status) ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setActionError('');
                setEditTitle(sr.title);
                setEditDescription(sr.description);
                setEditCategory(sr.category);
                setEditPriority(sr.priority);
                setEditPreferredDate(sr.preferredDate);
                setEditModalOpen(true);
              }}
            >
              Edit Request
            </Button>
          ) : null}
          {hasPermission('service_requests', 'delete') &&
          !['Converted to WO', 'Rejected', 'Closed'].includes(sr.status) ? (
            <Button size="sm" variant="danger" onClick={() => setArchiveModalOpen(true)}>
              Cancel Request
            </Button>
          ) : null}
        </div>
      </Card>
      {actionError ? (
        <div role="alert" className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {actionError}
        </div>
      ) : null}

      {/* Main Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 flex flex-col gap-5">
          {hasPermission('service_requests', 'assign') ? (
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Reported Problem & Intake Scope</h2>
            <p className="text-body-md text-on-surface leading-relaxed">{sr.description}</p>
            {sr.rejectionReason ? (
              <div className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
                <strong>Rejection Reason:</strong> {sr.rejectionReason}
              </div>
            ) : null}
          </Card>
          ) : null}

          <Card className="p-5 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-on-surface">Request Activity Timeline</h2>
            <ActivityTimeline events={remoteHistory ?? sr.timeline} />
          </Card>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-5">
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Linked Customer & Equipment</h2>
            <div className="flex flex-col gap-3 text-body-sm">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
                <div>
                  <p className="text-label-md text-on-surface">{customer?.name}</p>
                  <button
                    type="button"
                    onClick={() => customer && navigate(`/customers/${customer.id}`)}
                    className="text-secondary hover:underline text-body-sm"
                  >
                    Open Customer Profile
                  </button>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
                <div>
                  <p className="text-label-md text-on-surface">{location?.name}</p>
                  <p className="text-on-surface-muted">{location?.address}</p>
                  <p className="text-on-surface-muted mt-0.5">{location?.accessInstructions}</p>
                </div>
              </div>
              {asset ? (
                <div className="flex items-start gap-2.5">
                  <Cpu className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-label-md text-on-surface">{asset.name}</p>
                    <p className="font-mono text-mono-sm text-on-surface-muted">SN: {asset.serialNumber}</p>
                    <button
                      type="button"
                      onClick={() => navigate(`/assets/${asset.id}`)}
                      className="text-secondary hover:underline text-body-sm"
                    >
                      View Asset History
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </Card>

          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Assign Field Team</h2>
            <select
              aria-label="Assigned Team"
              value={selectedTeamId}
              onChange={(e) => {
                const nextTeamId = e.target.value;
                void handleStatusUpdate(sr.status, 'Assigned team updated', nextTeamId).then((updated) => {
                  if (updated) setSelectedTeamId(nextTeamId);
                });
              }}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.city})
                </option>
              ))}
            </select>
          </Card>
        </div>
      </div>

      {/* Convert to Work Order Modal */}
      <Modal
        open={convertModalOpen}
        onClose={() => setConvertModalOpen(false)}
        title="Convert Service Request to Work Order"
        subtitle={`Customer, location, asset, and priority from ${sr.id} will be preserved.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConvertModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleConvert}>
              Confirm Conversion
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label-md text-on-surface">Work Order Type</span>
            <select
              value={woType}
              onChange={(e) => setWoType(e.target.value as WorkOrderType)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              <option value="Corrective">Corrective</option>
              <option value="Emergency">Emergency</option>
              <option value="Inspection">Inspection</option>
              <option value="Preventive">Preventive</option>
              <option value="Installation">Installation</option>
              <option value="Warranty">Warranty</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Target Date</span>
            <input
              type="date"
              value={woDate}
              onChange={(e) => setWoDate(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Start Time</span>
            <input
              type="time"
              value={woStart}
              onChange={(e) => setWoStart(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </div>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject Service Request"
        subtitle="Provide a clear reason visible to operations and customer portal."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!rejectReason.trim()}
              onClick={() => {
                void handleStatusUpdate('Rejected', rejectReason.trim()).then((updated) => {
                  if (updated) setRejectModalOpen(false);
                });
              }}
            >
              Confirm Rejection
            </Button>
          </>
        }
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-label-md text-on-surface">Rejection Reason *</span>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Out of contract scope or duplicate of SR-2026-8838"
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
        </label>
      </Modal>

      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Service Request"
        subtitle="Update the reported issue details."
      >
        <form onSubmit={handleUpdate} className="grid grid-cols-1 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Issue summary</span>
            <input
              required
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Description</span>
            <textarea
              required
              rows={4}
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Category</span>
              <input
                required
                value={editCategory}
                onChange={(event) => setEditCategory(event.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Priority</span>
              <select
                value={editPriority}
                onChange={(event) => setEditPriority(event.target.value as PriorityLevel)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Preferred date</span>
            <input
              value={editPreferredDate}
              onChange={(event) => setEditPreferredDate(event.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">Save Changes</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        title="Cancel Service Request"
        subtitle="This request will be closed and removed from the active queue."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setArchiveModalOpen(false)}>Keep Request</Button>
          <Button variant="danger" onClick={() => void handleArchive()}>Cancel Request</Button>
        </div>
      </Modal>
    </div>
  );
};

export default ServiceRequestDetailPage;
