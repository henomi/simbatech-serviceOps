import React, {useEffect, useState} from 'react';
import {ArrowLeft, Camera, CheckCircle2, Plus} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, Modal, StatusBadge} from '../../components/ui/Primitives';

export const TechnicianExecutionPage: React.FC = () => {
  const {formatCurrency, accessToken} = useAuth();
  const {
    workOrders,
    getWorkOrder,
    customers,
    addWorkLog,
    toggleWorkOrderChecklist,
    addWorkOrderPart,
    uploadFieldPhoto,
    submitCustomerSignature,
    submitServiceReport,
  } = useAppData();
  const {params, navigate} = useRouter();

  const wo = workOrders.find((w) => w.id === params.id);
  const cust = customers.find((c) => c.id === wo?.customerId);

  const [diagnosis, setDiagnosis] = useState(
    'Open coil detected on 24V DC ATS control relay (fault code E-14).',
  );
  const [workPerformed, setWorkPerformed] = useState(
    'Isolated utility breaker, replaced 24V control relay and two 10A fuses, and completed 15-minute load transfer test.',
  );
  const [recommendations, setRecommendations] = useState(
    'Schedule preventive battery bank inspection in 90 days.',
  );
  const [laborHours, setLaborHours] = useState(2);
  const [customerRepName, setCustomerRepName] = useState(cust?.primaryContact ?? 'Yosef Mengistu');
  const [customerSignature, setCustomerSignature] = useState('');
  const [customerAck, setCustomerAck] = useState(true);
  const [photosCount, setPhotosCount] = useState(0);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logNote, setLogNote] = useState('');
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [partSku, setPartSku] = useState('');
  const [partName, setPartName] = useState('');
  const [partQty, setPartQty] = useState(1);
  const [partCost, setPartCost] = useState(1200);
  const [submittedReportId, setSubmittedReportId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!accessToken || !params.id) return;
    getWorkOrder(params.id).catch((error: unknown) => {
      setLoadError(error instanceof Error ? error.message : 'Unable to load work order.');
    });
  }, [accessToken, params.id]);

  if (!wo) {
    return (
      <div className="p-6">
        <p role={loadError ? 'alert' : undefined} className="text-body-md text-on-surface-muted">
          {loadError || 'Work order not found.'}
        </p>
      </div>
    );
  }

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await submitCustomerSignature(wo.id, {
        customerName: customerRepName,
        signature: customerSignature,
        acknowledged: customerAck,
      });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to submit customer signature.');
      return;
    }
    const report = submitServiceReport({
      workOrderId: wo.id,
      diagnosis,
      workPerformed,
      recommendations,
      customerRepName,
      customerAcknowledged: customerAck,
      laborHours,
    });
    if (report) {
      setSubmittedReportId(report.id);
    }
  };

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto flex flex-col gap-4">
      {actionError ? (
        <div role="alert" className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {actionError}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate(`/technician/work-orders/${wo.id}`)}>
          <ArrowLeft className="w-4 h-4" />
          Back to Job Details
        </Button>
        <div className="flex items-center gap-2">
          <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
          <StatusBadge status={wo.status} />
        </div>
      </div>

      {submittedReportId ? (
        <Card className="p-6 flex flex-col gap-3 bg-success-container/30 border-success/40">
          <div className="flex items-center gap-2 text-success font-headline text-headline-sm">
            <CheckCircle2 className="w-5 h-5" />
            Service Report {submittedReportId} Submitted
          </div>
          <p className="text-body-sm text-on-surface">
            Work Order {wo.id} has moved to <strong>Under Review</strong> and is queued for Technical Supervisor approval.
          </p>
          <div>
            <Button variant="primary" onClick={() => navigate('/technician/dashboard')}>
              Return to My Assignments
            </Button>
          </div>
        </Card>
      ) : (
        <form onSubmit={handleSubmitReport} className="flex flex-col gap-4">
          <Card className="p-4 sm:p-5 flex flex-col gap-4">
            <h1 className="font-headline text-headline-md text-on-surface">Field Service Report — {wo.title}</h1>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Diagnosis *</span>
              <textarea
                rows={2}
                required
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Work Performed *</span>
              <textarea
                rows={3}
                required
                value={workPerformed}
                onChange={(e) => setWorkPerformed(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-label-md text-on-surface">Labor Hours *</span>
                <input
                  type="number"
                  step={0.5}
                  min={0.5}
                  required
                  value={laborHours}
                  onChange={(e) => setLaborHours(Number(e.target.value))}
                  className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-label-md text-on-surface">Recommendations</span>
                <input
                  type="text"
                  value={recommendations}
                  onChange={(e) => setRecommendations(e.target.value)}
                  className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
                />
              </label>
            </div>
          </Card>

          {/* Work Logs & Checklist */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-md text-on-surface">Work Logs</h2>
                <Button size="sm" variant="secondary" type="button" onClick={() => setLogModalOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  Add Log
                </Button>
              </div>
              {wo.workLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-sm bg-surface border border-outline flex items-center justify-between gap-2 text-body-sm"
                >
                  <span className="text-on-surface">{log.note}</span>
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{log.timestamp}</span>
                </div>
              ))}
            </Card>

            <Card className="p-4 flex flex-col gap-2.5">
              <h2 className="font-title text-title-md text-on-surface">Inspection Checklist</h2>
              {wo.checklist.map((item) => (
                <label
                  key={item.id}
                  className="min-h-11 flex items-center gap-3 p-2.5 rounded-sm bg-surface border border-outline cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => {
                      void toggleWorkOrderChecklist(wo.id, item.id).catch((error: unknown) => {
                        setActionError(error instanceof Error ? error.message : 'Unable to update checklist.');
                      });
                    }}
                    className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
                  />
                  <span className="text-body-sm text-on-surface">{item.label}</span>
                </label>
              ))}
            </Card>
          </div>

          {/* Parts & Photos */}
          <Card className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Parts Used</h2>
              <Button size="sm" variant="secondary" type="button" onClick={() => setPartModalOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                Add Part
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {wo.partsUsed.map((part) => (
                <div
                  key={part.id}
                  className="p-3 rounded-sm bg-surface border border-outline flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-label-md text-on-surface">{part.name}</p>
                    <p className="text-body-sm text-on-surface-muted">
                      Qty: {part.quantity} · {part.sku}
                    </p>
                  </div>
                  <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                    {formatCurrency(part.quantity * part.unitCostEtb)}
                  </span>
                </div>
              ))}
            </div>

            <label className="mt-2 min-h-12 flex items-center justify-center gap-2 px-4 py-3 rounded-sm border border-dashed border-outline-strong bg-surface text-label-md text-on-surface cursor-pointer hover:bg-surface-subtle">
              <Camera className="w-4 h-4 text-secondary" />
              <span>Attach Site Photos ({photosCount} attached)</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className="sr-only"
                onChange={async (e) => {
                  const files = Array.from(e.target.files ?? []);
                  try {
                    for (const file of files) {
                      await uploadFieldPhoto(wo.id, file);
                      setPhotosCount((prev) => prev + 1);
                    }
                  } catch (error) {
                    setActionError(error instanceof Error ? error.message : 'Unable to upload job photo.');
                  } finally {
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </Card>

          {/* Customer Acknowledgment */}
          <Card className="p-4 flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface">Customer Acknowledgment</h2>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Customer Representative Name *</span>
              <input
                type="text"
                required
                value={customerRepName}
                onChange={(e) => setCustomerRepName(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Customer Signature (type full name) *</span>
              <input
                type="text"
                required
                value={customerSignature}
                onChange={(e) => setCustomerSignature(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <label className="min-h-11 flex items-center gap-3 p-3 rounded-sm bg-surface border border-outline">
              <input
                type="checkbox"
                checked={customerAck}
                onChange={(e) => setCustomerAck(e.target.checked)}
                className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
              />
              <span className="text-body-sm text-on-surface">Customer confirms work completed satisfactorily</span>
            </label>
          </Card>

          <Button type="submit" variant="primary" className="w-full justify-center py-3">
            Submit Service Report for Supervisor Review
          </Button>
        </form>
      )}

      {/* Add Log Modal */}
      <Modal open={logModalOpen} onClose={() => setLogModalOpen(false)} title="Add Field Work Log">
        <div className="flex flex-col gap-3">
          <input
            type="text"
            value={logNote}
            onChange={(e) => setLogNote(e.target.value)}
            placeholder="e.g. Verified phase-to-phase voltage at 400V"
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLogModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  await addWorkLog(wo.id, logNote);
                  setLogNote('');
                  setLogModalOpen(false);
                } catch (error) {
                  setActionError(error instanceof Error ? error.message : 'Unable to add work log.');
                }
              }}
            >
              Save Log
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Part Modal */}
      <Modal open={partModalOpen} onClose={() => setPartModalOpen(false)} title="Record Spare Part Used">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="SKU"
            value={partSku}
            onChange={(e) => setPartSku(e.target.value)}
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface font-mono"
          />
          <input
            type="text"
            placeholder="Part Name"
            value={partName}
            onChange={(e) => setPartName(e.target.value)}
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
          <input
            type="number"
            min={1}
            value={partQty}
            onChange={(e) => setPartQty(Number(e.target.value))}
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
          <input
            type="number"
            min={0}
            value={partCost}
            onChange={(e) => setPartCost(Number(e.target.value))}
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPartModalOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              if (partName.trim()) {
                try {
                  await addWorkOrderPart(wo.id, {
                    sku: partSku || 'PRT-MISC',
                    name: partName,
                    quantity: partQty,
                    unitCostEtb: partCost,
                  });
                } catch (error) {
                  setActionError(error instanceof Error ? error.message : 'Unable to record part.');
                  return;
                }
              }
              setPartSku('');
              setPartName('');
              setPartModalOpen(false);
            }}
          >
            Add Part
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default TechnicianExecutionPage;
