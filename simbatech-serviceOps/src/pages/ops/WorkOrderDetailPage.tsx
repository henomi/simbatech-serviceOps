import React, {useEffect, useState} from 'react';
import {ArrowLeft, Building2, CheckCircle2, Cpu, HardHat, MapPin, Plus, Trash2} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {WorkOrder, WorkOrderStatus} from '../../types/domain';
import {BackendWorkOrderAssignment, BackendWorkOrderAttachment} from '../../api/workOrders';
import {
  ActivityTimeline,
  Button,
  Card,
  Modal,
  PriorityBadge,
  StatusBadge,
} from '../../components/ui/Primitives';

const LIFECYCLE_STEPS: WorkOrderStatus[] = [
  'Draft',
  'Open',
  'Scheduled',
  'Assigned',
  'Accepted',
  'In Progress',
  'Completed',
  'Under Review',
  'Approved',
  'Closed',
];

export const WorkOrderDetailPage: React.FC = () => {
  const {formatCurrency, hasPermission, accessToken} = useAuth();
  const {
    workOrders,
    getWorkOrder,
    updateWorkOrderPriority,
    archiveWorkOrder,
    getWorkOrderHistory,
    getWorkOrderAssignments,
    removeWorkOrderAssignment,
    addWorkOrderAttachment,
    getWorkOrderAttachments,
    customers,
    locations,
    assets,
    technicians,
    serviceReports,
    updateWorkOrderStatus,
    toggleWorkOrderChecklist,
    addWorkLog,
    addWorkOrderPart,
  } = useAppData();
  const {params, navigate} = useRouter();

  const wo = workOrders.find((w) => w.id === params.id);
  const [newLog, setNewLog] = useState('');
  const [actionError, setActionError] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyEvents, setHistoryEvents] = useState<WorkOrder['timeline']>([]);
  const [assignments, setAssignments] = useState<BackendWorkOrderAssignment[]>([]);
  const [attachments, setAttachments] = useState<BackendWorkOrderAttachment[]>([]);
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [partSku, setPartSku] = useState('');
  const [partName, setPartName] = useState('');
  const [partQty, setPartQty] = useState(1);
  const [partCost, setPartCost] = useState(1500);

  useEffect(() => {
    if (!accessToken || !params.id) return;
    let active = true;
    setLoading(true);
    getWorkOrder(params.id)
      .catch((error: unknown) => {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to load work order.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, params.id]);

  useEffect(() => {
    if (!accessToken || !params.id) return;
    let active = true;
    Promise.all([
      getWorkOrderAssignments(params.id),
      getWorkOrderAttachments(params.id),
    ])
      .then(([workOrderAssignments, workOrderAttachments]) => {
        if (!active) return;
        setAssignments(workOrderAssignments);
        setAttachments(workOrderAttachments);
      })
      .catch((error: unknown) => {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to load work order details.');
      });
    return () => {
      active = false;
    };
  }, [accessToken, params.id]);

  useEffect(() => {
    if (!accessToken || !params.id) return;
    let active = true;
    getWorkOrderHistory(params.id)
      .then((history) => {
        if (active) setHistoryEvents(history);
      })
      .catch((error: unknown) => {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to load work order history.');
      });
    return () => {
      active = false;
    };
  }, [accessToken, params.id, wo?.timeline]);

  const runAction = (action: Promise<void>) => {
    setActionError('');
    void action.catch((error: unknown) => {
      setActionError(error instanceof Error ? error.message : 'Unable to update work order.');
    });
  };

  if (!wo) {
    return (
      <div className="p-6">
        {actionError ? <p role="alert" className="text-body-md text-danger">{actionError}</p> : null}
        <p className="text-body-md text-on-surface-muted">{loading ? 'Loading work order…' : 'Work order not found.'}</p>
      </div>
    );
  }

  const customer = customers.find((c) => c.id === wo.customerId);
  const location = locations.find((l) => l.id === wo.locationId);
  const asset = assets.find((a) => a.id === wo.assetId);
  const technician = technicians.find((t) => t.id === wo.assignedTechId);
  const linkedReport = serviceReports.find((r) => r.workOrderId === wo.id);

  const currentStepIdx = LIFECYCLE_STEPS.indexOf(wo.status);
  const canEdit = hasPermission('work_orders', 'edit');

  const partsTotalEtb = wo.partsUsed.reduce((sum, p) => sum + p.quantity * p.unitCostEtb, 0);

  const handleRemoveAssignment = async (assignmentId: string) => {
    setActionError('');
    try {
      await removeWorkOrderAssignment(wo.id, assignmentId);
      setAssignments((current) => current.filter((assignment) => assignment.id !== assignmentId));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to remove technician assignment.');
    }
  };

  const handleAttachmentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setActionError('');
    try {
      await addWorkOrderAttachment(wo.id, file);
      setAttachments(await getWorkOrderAttachments(wo.id));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to upload attachment.');
    } finally {
      event.target.value = '';
    }
  };

  const handleArchive = async () => {
    setActionError('');
    try {
      await archiveWorkOrder(wo.id);
      navigate('/work-orders');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to cancel work order.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      {actionError ? (
        <div role="alert" className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {actionError}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate('/work-orders')}>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Work Orders
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {linkedReport ? (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/service-reports/${linkedReport.id}`)}>
              View Service Report ({linkedReport.id})
            </Button>
          ) : null}
          {hasPermission('dispatch', 'assign') ? (
            <Button size="sm" variant="secondary" onClick={() => navigate('/dispatch')}>
              Open in Dispatch
            </Button>
          ) : null}
          {canEdit && !['Closed', 'Cancelled'].includes(wo.status) ? (
            <Button size="sm" variant="danger" onClick={() => void handleArchive()}>
              Cancel Work Order
            </Button>
          ) : null}
        </div>
      </div>

      {/* Header & Lifecycle Bar */}
      <Card className="p-5 flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
              <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
                {wo.type}
              </span>
              {canEdit ? (
                <select
                  aria-label="Change work order priority"
                  value={wo.priority}
                  onChange={(event) => {
                    setActionError('');
                    void updateWorkOrderPriority(wo.id, event.target.value as typeof wo.priority).catch((error: unknown) => {
                      setActionError(error instanceof Error ? error.message : 'Unable to update priority.');
                    });
                  }}
                  className="px-2 py-1 rounded-xs bg-surface border border-outline text-label-sm text-on-surface"
                >
                  {(['Critical', 'High', 'Medium', 'Low'] as const).map((priority) => (
                    <option key={priority} value={priority}>{priority}</option>
                  ))}
                </select>
              ) : <PriorityBadge priority={wo.priority} />}
              <StatusBadge status={wo.status} />
              <StatusBadge status={wo.slaRisk} />
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface">{wo.title}</h1>
            <p className="text-body-sm text-on-surface-muted">
              Scheduled: {wo.scheduledDate} · {wo.scheduledStart}–{wo.scheduledEnd} ({wo.estimatedDurationHours}h) · SLA:{' '}
              {wo.slaTargetLabel}
            </p>
          </div>

          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {wo.status !== 'Closed' && wo.status !== 'Cancelled' ? (
                <select
                  aria-label="Transition work order status"
                  value={wo.status}
                  onChange={(e) => runAction(updateWorkOrderStatus(wo.id, e.target.value as WorkOrderStatus))}
                  className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-label-md text-on-surface focus:border-secondary focus:outline-none"
                >
                  {[...LIFECYCLE_STEPS, 'On Hold', 'Cancelled'].map((st) => (
                    <option key={st} value={st}>
                      Status: {st}
                    </option>
                  ))}
                </select>
              ) : null}
              {wo.status === 'Approved' ? (
                <Button variant="primary" size="sm" onClick={() => runAction(updateWorkOrderStatus(wo.id, 'Closed'))}>
                  Close Work Order
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* 10-Stage Visual Lifecycle Stepper */}
        <div className="pt-4 border-t border-outline overflow-x-auto">
          <ol className="flex items-center gap-1.5 min-w-max">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const completed = currentStepIdx > idx;
              const current = currentStepIdx === idx;
              return (
                <li key={step} className="flex items-center gap-1.5">
                  <div
                    className={`px-2.5 py-1 rounded-xs text-label-sm font-label flex items-center gap-1.5 ${
                      current
                        ? 'bg-secondary text-on-secondary'
                        : completed
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-surface-subtle text-on-surface-muted'
                    }`}
                  >
                    {completed ? <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> : null}
                    <span>{step}</span>
                  </div>
                  {idx < LIFECYCLE_STEPS.length - 1 ? (
                    <span className="w-3 h-px bg-outline-strong" aria-hidden="true" />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </Card>

      {/* Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* Scope */}
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Work Scope & Technical Brief</h2>
            <p className="text-body-md text-on-surface leading-relaxed">{wo.description}</p>
          </Card>

          {/* Inspection Checklist */}
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Inspection Checklist ({wo.checklist.filter((c) => c.checked).length}/{wo.checklist.length})
            </h2>
            <div className="flex flex-col gap-2">
              {wo.checklist.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center gap-3 p-3 rounded-sm bg-surface border border-outline cursor-pointer hover:bg-surface-subtle"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    disabled={!canEdit}
                    onChange={() => runAction(toggleWorkOrderChecklist(wo.id, item.id))}
                    className="w-4 h-4 rounded-xs border-outline-strong text-secondary focus:ring-secondary"
                  />
                  <span className={`text-body-sm ${item.checked ? 'text-on-surface line-through opacity-75' : 'text-on-surface'}`}>
                    {item.label}
                  </span>
                </label>
              ))}
            </div>
          </Card>

          {/* Parts Used */}
          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">Parts & Materials Consumed</h2>
                <p className="text-body-sm text-on-surface-muted tabular-nums">
                  Total Parts Cost: {formatCurrency(partsTotalEtb)}
                </p>
              </div>
              {canEdit ? (
                <Button size="sm" variant="secondary" onClick={() => setPartModalOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  Add Part
                </Button>
              ) : null}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-left border-collapse">
                <thead className="bg-surface-subtle border-b border-outline">
                  <tr>
                    <th className="px-4 py-2.5 text-label-md text-on-surface">SKU</th>
                    <th className="px-4 py-2.5 text-label-md text-on-surface">Part Name</th>
                    <th className="px-4 py-2.5 text-label-md text-on-surface text-right">Qty</th>
                    <th className="px-4 py-2.5 text-label-md text-on-surface text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {wo.partsUsed.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-4 text-body-sm text-on-surface-muted">
                        No spare parts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    wo.partsUsed.map((part) => (
                      <tr key={part.id}>
                        <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted">{part.sku}</td>
                        <td className="px-4 py-3 text-body-sm text-on-surface">{part.name}</td>
                        <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">
                          {part.quantity}
                        </td>
                        <td className="px-4 py-3 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                          {formatCurrency(part.quantity * part.unitCostEtb)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Work Logs */}
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Technician Work Logs</h2>
            <div className="flex flex-col gap-2">
              {wo.workLogs.length === 0 ? (
                <p className="text-body-sm text-on-surface-muted">No field logs added yet.</p>
              ) : (
                wo.workLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-sm bg-surface border border-outline flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-body-sm text-on-surface">{log.note}</p>
                      <p className="text-label-sm text-on-surface-muted">{log.author}</p>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{log.timestamp}</span>
                  </div>
                ))
              )}
            </div>
            {canEdit ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await addWorkLog(wo.id, newLog);
                    setNewLog('');
                  } catch (error) {
                    setActionError(error instanceof Error ? error.message : 'Unable to add work log.');
                  }
                }}
                className="flex gap-2 pt-2"
              >
                <input
                  type="text"
                  value={newLog}
                  onChange={(e) => setNewLog(e.target.value)}
                  placeholder="Append field work note..."
                  className="flex-1 px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
                />
                <Button type="submit" size="sm" variant="primary">
                  Add Log
                </Button>
              </form>
            ) : null}
          </Card>
        </div>

        {/* Right Sidebar Metadata & Timeline */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          <Card className="p-5 flex flex-col gap-3.5 text-body-sm">
            <h2 className="font-headline text-headline-sm text-on-surface">Assignment & Site Metadata</h2>
            <div className="flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
              <div>
                <p className="text-label-md text-on-surface">{customer?.name}</p>
                <button
                  type="button"
                  onClick={() => customer && navigate(`/customers/${customer.id}`)}
                  className="text-secondary hover:underline"
                >
                  View Customer
                </button>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
              <div>
                <p className="text-label-md text-on-surface">{location?.name}</p>
                <p className="text-on-surface-muted">{location?.address}</p>
                <p className="font-mono text-mono-sm text-on-surface-muted">{location?.gps}</p>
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
                    className="text-secondary hover:underline"
                  >
                    Open Asset Profile
                  </button>
                </div>
              </div>
            ) : null}
            <div className="flex items-start gap-2.5 pt-2 border-t border-outline">
              <HardHat className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
              <div>
                <p className="text-label-md text-on-surface">
                  {technician ? technician.name : 'Unassigned'}
                </p>
                <p className="text-on-surface-muted">
                  {technician ? `${technician.teamName} · ${technician.phone}` : 'Assign via Dispatch Workspace'}
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-5 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-on-surface">Lifecycle Activity Log</h2>
            <ActivityTimeline events={historyEvents.length ? historyEvents : wo.timeline} />
          </Card>
        </div>
      </div>

      <Card className="p-5 flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm text-on-surface">Assigned Technicians</h2>
        {assignments.length ? assignments.map((assignment) => (
          <div key={assignment.id} className="flex items-center justify-between gap-3 text-body-sm">
            <span className="text-on-surface">{assignment.technician_id}</span>
            {canEdit ? (
              <Button size="sm" variant="ghost" onClick={() => void handleRemoveAssignment(assignment.id)}>
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Remove
              </Button>
            ) : null}
          </div>
        )) : <p className="text-body-sm text-on-surface-muted">No technicians assigned.</p>}
      </Card>

      <Card className="p-5 flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm text-on-surface">Attachments</h2>
        {attachments.map((attachment) => (
          <a
            key={attachment.id}
            href={`data:${attachment.content_type};base64,${attachment.content_base64 ?? ''}`}
            download={attachment.file_name}
            className="text-body-sm text-secondary hover:underline"
          >
            {attachment.file_name} ({Math.ceil(attachment.size_bytes / 1024)} KB)
          </a>
        ))}
        {canEdit ? (
          <label className="flex flex-col gap-1.5 text-label-sm text-on-surface">
            Upload PDF or image (up to 10 MB)
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={handleAttachmentUpload}
              className="text-body-sm"
            />
          </label>
        ) : null}
      </Card>

      {/* Add Part Modal */}
      <Modal
        open={partModalOpen}
        onClose={() => setPartModalOpen(false)}
        title="Add Spare Part"
        subtitle={`Record parts consumed on ${wo.id}`}
      >
        <form
          id="wo-part-form"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await addWorkOrderPart(wo.id, {sku: partSku, name: partName, quantity: partQty, unitCostEtb: partCost});
              setPartSku('');
              setPartName('');
              setPartModalOpen(false);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : 'Unable to add part.');
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Part SKU *</span>
            <input
              type="text"
              required
              value={partSku}
              onChange={(e) => setPartSku(e.target.value)}
              placeholder="PRT-FLT-1808"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Part Name *</span>
            <input
              type="text"
              required
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              placeholder="Fuel Water Separator"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Quantity *</span>
            <input
              type="number"
              min={1}
              required
              value={partQty}
              onChange={(e) => setPartQty(Number(e.target.value))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Unit Cost (ETB) *</span>
            <input
              type="number"
              min={0}
              required
              value={partCost}
              onChange={(e) => setPartCost(Number(e.target.value))}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </form>
        <div className="mt-5 pt-4 border-t border-outline flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPartModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="wo-part-form" variant="primary">
            Add Part
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default WorkOrderDetailPage;
