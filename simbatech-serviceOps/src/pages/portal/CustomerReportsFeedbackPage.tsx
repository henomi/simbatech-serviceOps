import React, {useMemo, useState} from 'react';
import {CheckCircle2, Star} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {ServiceReport} from '../../types/domain';
import {Button, Card, Modal, StatusBadge, Tabs} from '../../components/ui/Primitives';

export const CustomerReportsFeedbackPage: React.FC = () => {
  const {currentUser} = useAuth();
  const {serviceReports, assets, technicians, acknowledgeReportAsCustomer} = useAppData();

  const custId = currentUser?.customerId ?? 'CUST-2026-0104';
  const myReports = useMemo(() => serviceReports.filter((r) => r.customerId === custId), [serviceReports, custId]);

  const [tab, setTab] = useState('reports');
  const [feedbackReport, setFeedbackReport] = useState<ServiceReport | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(true);
  const [prefsSaved, setPrefsSaved] = useState(false);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Service Reports, Feedback & Settings</h1>
        <p className="text-body-md text-on-surface-muted">
          Review completed maintenance reports, acknowledge work quality, and manage portal alert preferences.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 pt-4">
          <Tabs
            activeId={tab}
            onChange={setTab}
            tabs={[
              {id: 'reports', label: 'Completed Service Reports', count: myReports.length},
              {id: 'settings', label: 'Portal Preferences'},
            ]}
          />
        </div>

        {tab === 'reports' ? (
          <div className="p-5 flex flex-col gap-4">
            {myReports.map((rpt) => {
              const asset = assets.find((a) => a.id === rpt.assetId);
              const tech = technicians.find((t) => t.id === rpt.technicianId);
              return (
                <div key={rpt.id} className="p-4 rounded-sm border border-outline bg-surface flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-secondary">{rpt.id}</span>
                      <span className="text-body-sm text-on-surface-muted">WO: {rpt.workOrderId}</span>
                    </div>
                    <StatusBadge status={rpt.status} />
                  </div>
                  <p className="text-label-md text-on-surface">{asset?.name ?? 'Equipment Maintenance'}</p>
                  <p className="text-body-sm text-on-surface">{rpt.workPerformed}</p>
                  <p className="text-body-sm text-on-surface-muted">
                    Engineer: {tech?.name} · Submitted {rpt.submittedAt}
                  </p>

                  <div className="pt-3 border-t border-outline flex flex-wrap items-center justify-between gap-3">
                    {rpt.customerFeedbackRating ? (
                      <div className="flex items-center gap-2 text-body-sm text-on-surface">
                        <CheckCircle2 className="w-4 h-4 text-success" />
                        <span>
                          Signed off ({rpt.customerFeedbackRating}/5): “{rpt.customerFeedbackComment}”
                        </span>
                      </div>
                    ) : (
                      <span className="text-body-sm text-on-surface-muted">Awaiting your feedback rating</span>
                    )}
                    <Button size="sm" variant="primary" onClick={() => setFeedbackReport(rpt)}>
                      {rpt.customerFeedbackRating ? 'Update Feedback' : 'Acknowledge & Rate'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-5 max-w-lg flex flex-col gap-4">
            {prefsSaved ? (
              <div className="p-3 rounded-sm bg-success-container text-on-success-container text-body-sm">
                Portal notification preferences saved.
              </div>
            ) : null}
            <label className="flex items-center justify-between p-3 rounded-sm bg-surface border border-outline">
              <span className="text-body-sm text-on-surface">Email alerts on technician dispatch & arrival</span>
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-sm bg-surface border border-outline">
              <span className="text-body-sm text-on-surface">SMS notifications for critical outage tickets</span>
              <input
                type="checkbox"
                checked={smsAlerts}
                onChange={(e) => setSmsAlerts(e.target.checked)}
                className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
              />
            </label>
            <div>
              <Button variant="primary" onClick={() => setPrefsSaved(true)}>
                Save Preferences
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(feedbackReport)}
        onClose={() => setFeedbackReport(null)}
        title={`Acknowledge Service Report — ${feedbackReport?.id ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFeedbackReport(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (feedbackReport) {
                  acknowledgeReportAsCustomer(
                    feedbackReport.id,
                    rating,
                    comment || 'Work completed to satisfaction.',
                  );
                }
                setFeedbackReport(null);
                setComment('');
              }}
            >
              Submit Acknowledgment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <span className="text-label-md text-on-surface block mb-2">Service Quality Rating</span>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`p-2 rounded-sm border ${
                    star <= rating
                      ? 'bg-warning-container border-warning text-warning'
                      : 'bg-surface border-outline-strong text-on-surface-muted'
                  }`}
                  aria-label={`${star} stars`}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Feedback Comment</span>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share feedback on engineer professionalism and repair quality..."
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
        </div>
      </Modal>
    </div>
  );
};

export default CustomerReportsFeedbackPage;
