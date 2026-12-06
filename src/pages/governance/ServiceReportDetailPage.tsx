import React, {useState} from 'react';
import {ArrowLeft, CheckCircle2, Printer, RotateCcw, XCircle} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, Modal, StatusBadge} from '../../components/ui/Primitives';

export const ServiceReportDetailPage: React.FC = () => {
  const {formatCurrency, hasPermission} = useAuth();
  const {serviceReports, customers, assets, technicians, reviewServiceReport} = useAppData();
  const {params, navigate} = useRouter();

  const report = serviceReports.find((r) => r.id === params.id) ?? serviceReports[0];
  const [decisionModal, setDecisionModal] = useState<'Corrections Requested' | 'Rejected' | null>(null);
  const [reasonNote, setReasonNote] = useState('');
  const [printSuccess, setPrintSuccess] = useState(false);

  if (!report) {
    return (
      <div className="p-6">
        <p className="text-body-md text-on-surface-muted">Service report not found.</p>
      </div>
    );
  }

  const customer = customers.find((c) => c.id === report.customerId);
  const asset = assets.find((a) => a.id === report.assetId);
  const technician = technicians.find((t) => t.id === report.technicianId);
  const canApprove = hasPermission('service_reports', 'approve');

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={() => navigate('/service-reports')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Service Reports
        </Button>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setPrintSuccess(true);
              window.print();
            }}
          >
            <Printer className="w-4 h-4" />
            Export PDF / Print
          </Button>
        </div>
      </div>

      {printSuccess ? (
        <div className="p-3 rounded-sm bg-accent-container text-on-accent-container text-body-sm">
          Report summary formatted for PDF export.
        </div>
      ) : null}

      <Card className="p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm text-secondary">{report.id}</span>
            <span className="font-mono text-mono-sm text-on-surface-muted">WO: {report.workOrderId}</span>
            <StatusBadge status={report.status} />
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Field Service Report — {customer?.name}
          </h1>
          <p className="text-body-sm text-on-surface-muted">
            Technician: {technician?.name} · Submitted {report.submittedAt} · Asset: {asset?.name ?? 'General'}
          </p>
        </div>

        {canApprove && report.status === 'Pending Review' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDecisionModal('Corrections Requested')}
            >
              <RotateCcw className="w-4 h-4" />
              Request Corrections
            </Button>
            <Button size="sm" variant="danger" onClick={() => setDecisionModal('Rejected')}>
              <XCircle className="w-4 h-4" />
              Reject
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                reviewServiceReport(report.id, 'Approved', 'Verified technical diagnosis and customer sign-off.')
              }
            >
              <CheckCircle2 className="w-4 h-4" />
              Approve Report
            </Button>
          </div>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 flex flex-col gap-5">
          <Card className="p-5 flex flex-col gap-4">
            <div>
              <h2 className="text-label-md text-on-surface-muted uppercase tracking-wide">Diagnosis</h2>
              <p className="text-body-md text-on-surface mt-1">{report.diagnosis}</p>
            </div>
            <div className="pt-3 border-t border-outline">
              <h2 className="text-label-md text-on-surface-muted uppercase tracking-wide">Work Performed</h2>
              <p className="text-body-md text-on-surface mt-1">{report.workPerformed}</p>
            </div>
            <div className="pt-3 border-t border-outline">
              <h2 className="text-label-md text-on-surface-muted uppercase tracking-wide">Recommendations</h2>
              <p className="text-body-md text-on-surface mt-1">{report.recommendations}</p>
            </div>
          </Card>

          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Checklist Verification</h2>
            <div className="flex flex-col gap-2">
              {report.checklistResults.map((chk) => (
                <div
                  key={chk.id}
                  className="p-3 rounded-sm bg-surface border border-outline flex items-center justify-between gap-3"
                >
                  <span className="text-body-sm text-on-surface">{chk.label}</span>
                  <StatusBadge status={chk.checked ? 'Passed' : 'Pending'} />
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-on-surface">Parts & Labor Cost Summary</h2>
              <span className="font-mono text-mono-sm text-on-surface font-semibold tabular-nums">
                Total: {formatCurrency(report.totalCostEtb)}
              </span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">SKU</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface">Item</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface text-right">Qty</th>
                  <th className="px-4 py-2.5 text-label-md text-on-surface text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {report.partsUsed.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted">{p.sku}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface">{p.name}</td>
                    <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">{p.quantity}</td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                      {formatCurrency(p.quantity * p.unitCostEtb)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted">LABOR</td>
                  <td className="px-4 py-3 text-body-sm text-on-surface">Field Engineering Labor</td>
                  <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">
                    {report.laborHours} hrs
                  </td>
                  <td className="px-4 py-3 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                    {formatCurrency(Math.round(report.laborHours * 1800))}
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-5">
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-on-surface">Customer Acknowledgment</h2>
            <p className="text-body-sm text-on-surface">
              Representative: <strong>{report.customerRepName}</strong>
            </p>
            <StatusBadge status={report.customerAcknowledged ? 'Approved' : 'Pending'} />
            <p className="text-body-sm text-on-surface-muted">{report.photosCount} site photo(s) attached.</p>
            {report.customerFeedbackRating ? (
              <div className="pt-2 border-t border-outline text-body-sm">
                <p className="text-label-md text-on-surface">Customer Rating: {report.customerFeedbackRating} / 5</p>
                <p className="text-on-surface-muted mt-0.5">{report.customerFeedbackComment}</p>
              </div>
            ) : null}
          </Card>

          <Card className="p-5 flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm text-on-surface">Supervisor Decision Log</h2>
            {report.supervisorReviewer ? (
              <>
                <p className="text-body-sm text-on-surface">
                  Reviewed by <strong>{report.supervisorReviewer}</strong> on {report.reviewedAt}
                </p>
                <p className="text-body-sm text-on-surface-muted">{report.supervisorDecisionNote}</p>
              </>
            ) : (
              <p className="text-body-sm text-on-surface-muted">Awaiting Technical Supervisor sign-off.</p>
            )}
          </Card>
        </div>
      </div>

      {/* Corrections / Reject Mandatory Reason Modal */}
      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={decisionModal === 'Rejected' ? 'Reject Service Report' : 'Request Field Corrections'}
        subtitle="Provide specific technical notes for the field technician."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecisionModal(null)}>
              Cancel
            </Button>
            <Button
              variant={decisionModal === 'Rejected' ? 'danger' : 'primary'}
              disabled={!reasonNote.trim()}
              onClick={() => {
                if (decisionModal) {
                  reviewServiceReport(report.id, decisionModal, reasonNote.trim());
                }
                setReasonNote('');
                setDecisionModal(null);
              }}
            >
              Confirm Decision
            </Button>
          </>
        }
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-label-md text-on-surface">Supervisor Note / Mandatory Reason *</span>
          <textarea
            rows={3}
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
            placeholder="Specify missing test measurements, photos, or parts serial numbers..."
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
        </label>
      </Modal>
    </div>
  );
};

export default ServiceReportDetailPage;
