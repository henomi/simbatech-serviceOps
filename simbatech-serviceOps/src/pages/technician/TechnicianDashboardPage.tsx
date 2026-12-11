import React, {useState} from 'react';
import {Check, Clock, MapPin, Play, XCircle} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, Modal, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';

export const TechnicianDashboardPage: React.FC = () => {
  const {currentUser} = useAuth();
  const {workOrders, customers, locations, updateWorkOrderStatus} = useAppData();
  const {navigate} = useRouter();

  const technicianIds = [currentUser?.technicianId, currentUser?.id].filter((id): id is string => Boolean(id));
  if (technicianIds.length === 0) technicianIds.push('TECH-01');
  const myJobs = workOrders.filter(
    (workOrder) => technicianIds.includes(workOrder.assignedTechId ?? '') && workOrder.status !== 'Cancelled',
  );

  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState('');

  const changeStatus = async (workOrderId: string, status: Parameters<typeof updateWorkOrderStatus>[1], reason?: string): Promise<boolean> => {
    setActionError('');
    try {
      await updateWorkOrderStatus(workOrderId, status, reason);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update work order status.');
      return false;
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
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">My Field Assignments</h1>
          <p className="text-body-md text-on-surface-muted">
            {currentUser?.fullName} · {myJobs.length} assigned work order(s)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {myJobs.map((wo) => {
          const cust = customers.find((c) => c.id === wo.customerId);
          const loc = locations.find((l) => l.id === wo.locationId);
          return (
            <Card key={wo.id} className="p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
                <div className="flex items-center gap-1.5">
                  <PriorityBadge priority={wo.priority} />
                  <StatusBadge status={wo.status} />
                </div>
              </div>

              <div>
                <h2 className="font-title text-title-md text-on-surface">{wo.title}</h2>
                <p className="text-body-sm text-on-surface-muted mt-0.5">{cust?.name}</p>
              </div>

              <div className="text-body-sm text-on-surface-muted flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-secondary shrink-0" />
                  {loc?.name} ({loc?.city})
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-4 h-4 text-secondary shrink-0" />
                  {wo.scheduledDate} · {wo.scheduledStart}–{wo.scheduledEnd}
                </span>
              </div>

              <div className="pt-3 border-t border-outline flex flex-wrap items-center gap-2 mt-auto">
                {wo.status === 'Assigned' || wo.status === 'Scheduled' ? (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      className="flex-1 justify-center"
                      onClick={() => void changeStatus(wo.id, 'Accepted')}
                    >
                      <Check className="w-4 h-4" />
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setRejectTargetId(wo.id)}
                    >
                      <XCircle className="w-4 h-4" />
                      Decline
                    </Button>
                  </>
                ) : wo.status === 'Accepted' ? (
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1 justify-center"
                    onClick={async () => {
                      if (await changeStatus(wo.id, 'In Progress')) navigate(`/technician/work-orders/${wo.id}/execute`);
                    }}
                  >
                    <Play className="w-4 h-4" />
                    Start Field Work
                  </Button>
                ) : wo.status === 'In Progress' ? (
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1 justify-center"
                    onClick={() => navigate(`/technician/work-orders/${wo.id}/execute`)}
                  >
                    Continue Execution & Report
                  </Button>
                ) : null}

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate(`/technician/work-orders/${wo.id}`)}
                >
                  Details
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Reject Assignment Reason Modal */}
      <Modal
        open={Boolean(rejectTargetId)}
        onClose={() => setRejectTargetId(null)}
        title={`Decline Assignment — ${rejectTargetId ?? ''}`}
        subtitle="Dispatcher will be notified immediately to reassign this work order."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTargetId(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!rejectReason.trim()}
              onClick={async () => {
                if (rejectTargetId && await changeStatus(rejectTargetId, 'Open', `Technician declined: ${rejectReason.trim()}`)) {
                  setRejectReason('');
                  setRejectTargetId(null);
                }
              }}
            >
              Confirm Decline
            </Button>
          </>
        }
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-label-md text-on-surface">Mandatory Reason *</span>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Missing spare relay kit or overlapping emergency on site..."
            className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
          />
        </label>
      </Modal>
    </div>
  );
};

export default TechnicianDashboardPage;
