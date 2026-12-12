import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Calendar, CheckCircle2, MapPin, ShieldAlert, UserCheck} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {WorkOrder} from '../../types/domain';
import {Button, Card, Modal, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';
import {BackendDispatchBoardItem, getAvailableTechnicians, getDispatchBoard} from '../../api/schedules';
import {mapBackendTechnician} from '../../api/technicians';

function addHours(start: string, hours: number): string {
  const [h, m] = start.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, Math.round((h || 0) * 60 + (m || 0) + hours * 60));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function localISODate(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export const DispatchWorkspacePage: React.FC = () => {
  const {accessToken} = useAuth();
  const {workOrders, technicians, customers, locations, checkDispatchConflicts, assignWorkOrder} = useAppData();
  const {navigate} = useRouter();

  const [selectedDate, setSelectedDate] = useState(localISODate);
  const [assignModalWo, setAssignModalWo] = useState<WorkOrder | null>(null);
  const [targetTechId, setTargetTechId] = useState(technicians[0]?.id ?? '');
  const [targetDate, setTargetDate] = useState(localISODate);
  const [targetStart, setTargetStart] = useState('14:30');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [board, setBoard] = useState<BackendDispatchBoardItem[]>([]);
  const [boardLoaded, setBoardLoaded] = useState(false);
  const [boardRefresh, setBoardRefresh] = useState(0);
  const [boardError, setBoardError] = useState('');
  const [availableTechIds, setAvailableTechIds] = useState<string[] | null>(null);
  const [availabilityError, setAvailabilityError] = useState('');

  useEffect(() => {
    if (!accessToken) {
      setBoard([]);
      setBoardLoaded(false);
      setBoardError('');
      return;
    }
    let active = true;
    void getDispatchBoard(accessToken, selectedDate)
      .then((response) => {
        if (active) {
          setBoard(response.dispatch_board);
          setBoardLoaded(true);
          setBoardError('');
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setBoardLoaded(true);
          setBoardError(error instanceof Error ? error.message : 'Unable to load dispatch board.');
        }
      });
    return () => {
      active = false;
    };
  }, [accessToken, selectedDate, boardRefresh]);

  useEffect(() => {
    if (!accessToken || !assignModalWo) {
      setAvailableTechIds(null);
      setAvailabilityError('');
      return;
    }
    let active = true;
    setAvailableTechIds(null);
    setAvailabilityError('');
    void getAvailableTechnicians(
      accessToken,
      targetDate,
      targetStart,
      addHours(targetStart, assignModalWo.estimatedDurationHours),
    )
      .then((response) => {
        if (active) setAvailableTechIds(response.technicians.filter((item) => item.available).map((item) => item.technician.id));
      })
      .catch((error: unknown) => {
        if (active) setAvailabilityError(error instanceof Error ? error.message : 'Unable to check technician availability.');
      });
    return () => {
      active = false;
    };
  }, [accessToken, assignModalWo, targetDate, targetStart]);

  const unassignedWos = useMemo(
    () => workOrders.filter((w) => !w.assignedTechId && !['Closed', 'Cancelled'].includes(w.status)),
    [workOrders],
  );

  const urgentUnassigned = unassignedWos.filter((w) => w.priority === 'Critical' || w.priority === 'High');
  const boardTechnicians = accessToken && boardLoaded
    ? board.map((item) => mapBackendTechnician(item.technician))
    : technicians;

  const conflictEvaluation = useMemo(() => {
    if (!assignModalWo || !targetTechId) return {hasConflict: false, warnings: []};
    return checkDispatchConflicts(
      assignModalWo.id,
      targetTechId,
      targetDate,
      targetStart,
      assignModalWo.estimatedDurationHours,
    );
  }, [assignModalWo, targetTechId, targetDate, targetStart, checkDispatchConflicts]);

  const openAssignModal = (wo: WorkOrder) => {
    setAssignModalWo(wo);
    setTargetDate(wo.scheduledDate || selectedDate);
    setTargetStart(wo.scheduledStart || '09:00');
    setTargetTechId(technicians[0]?.id ?? '');
  };

  const confirmAssignment = async () => {
    if (!assignModalWo || !targetTechId) return;
    const end = addHours(targetStart, assignModalWo.estimatedDurationHours);
    try {
      await assignWorkOrder(assignModalWo.id, targetTechId, targetDate, targetStart, end);
      const techName = technicians.find((t) => t.id === targetTechId)?.name ?? 'Technician';
      setFeedbackMsg(`Assigned ${assignModalWo.id} to ${techName} on ${targetDate} (${targetStart}–${end}).`);
      setBoardRefresh((refresh) => refresh + 1);
      setAssignModalWo(null);
    } catch (error) {
      setFeedbackMsg(error instanceof Error ? error.message : 'Unable to assign technician.');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Dispatch Workspace</h1>
          <p className="text-body-md text-on-surface-muted">
            Assign unassigned work orders with real-time overlap, working hours, off-duty, and skill-match checks.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <label className="flex items-center gap-2 text-label-md text-on-surface">
            <Calendar className="w-4 h-4 text-on-surface-muted" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 rounded-sm bg-surface-card border border-outline-strong text-body-sm text-on-surface"
            />
          </label>
        </div>
      </div>

      {/* Urgent Banner */}
      {urgentUnassigned.length > 0 ? (
        <div className="p-3.5 rounded-md bg-warning-container text-on-warning-container border border-warning/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="text-body-sm font-medium">
              {urgentUnassigned.length} high/critical unassigned work order(s) require immediate dispatch scheduling.
            </span>
          </div>
          <Button size="sm" variant="primary" onClick={() => openAssignModal(urgentUnassigned[0])}>
            Dispatch {urgentUnassigned[0].id}
          </Button>
        </div>
      ) : null}

      {feedbackMsg ? (
        <div className="p-3 rounded-sm bg-success-container text-on-success-container text-body-sm flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {feedbackMsg}
          </span>
          <button type="button" onClick={() => setFeedbackMsg('')} className="text-label-sm underline">
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Split Dispatch Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Unassigned Work Orders Queue */}
        <Card className="xl:col-span-4 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Unassigned Queue ({unassignedWos.length})
            </h2>
            <span className="text-label-sm text-on-surface-muted">Click to assign</span>
          </div>

          {unassignedWos.length === 0 ? (
            <p className="text-body-sm text-on-surface-muted py-6 text-center">
              All active work orders have been assigned to technicians.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {unassignedWos.map((wo) => {
                const cust = customers.find((c) => c.id === wo.customerId);
                const loc = locations.find((l) => l.id === wo.locationId);
                return (
                  <div
                    key={wo.id}
                    className="p-3.5 rounded-sm border border-outline bg-surface flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/work-orders/${wo.id}`)}
                        className="font-mono text-mono-sm text-secondary hover:underline"
                      >
                        {wo.id}
                      </button>
                      <PriorityBadge priority={wo.priority} />
                    </div>
                    <p className="text-label-md text-on-surface">{wo.title}</p>
                    <div className="text-body-sm text-on-surface-muted flex flex-col gap-0.5">
                      <span>{cust?.name}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        {loc?.name} ({loc?.city})
                      </span>
                      <span className="tabular-nums">
                        Requested: {wo.scheduledDate} · {wo.scheduledStart} ({wo.estimatedDurationHours}h)
                      </span>
                    </div>
                    <div className="pt-2 border-t border-outline flex items-center justify-between gap-2">
                      <span className="text-label-sm text-on-surface-muted">{wo.category}</span>
                      <Button size="sm" variant="primary" onClick={() => openAssignModal(wo)}>
                        <UserCheck className="w-3.5 h-3.5" />
                        Assign
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right: Technician Schedule Board */}
        <Card className="xl:col-span-8 p-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Technician Schedule Grid ({selectedDate})
              </h2>
              <p className="text-body-sm text-on-surface-muted">
                Business hours 08:00–17:30 EAT · Click any job to inspect lifecycle
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {boardError ? (
              <p role="alert" className="text-body-sm text-danger">{boardError}</p>
            ) : null}
            {boardTechnicians.map((tech) => {
              const schedules = board.find((item) => item.technician.id === tech.id)?.schedules ?? [];
              const assignedJobs = accessToken
                ? schedules.flatMap((schedule) => {
                    const workOrder = workOrders.find((item) => item.id === schedule.work_order_id);
                    return workOrder
                      ? [{...workOrder, scheduledDate: schedule.scheduled_date, scheduledStart: schedule.start_time, scheduledEnd: schedule.end_time}]
                      : [];
                  })
                : workOrders.filter(
                    (w) =>
                      w.assignedTechId === tech.id &&
                      w.scheduledDate === selectedDate &&
                      w.status !== 'Cancelled',
                  );
              return (
                <div
                  key={tech.id}
                  className="p-4 rounded-sm border border-outline bg-surface flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                        {tech.initials}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigate(`/technicians/${tech.id}`)}
                            className="text-label-lg text-on-surface hover:text-secondary"
                          >
                            {tech.name}
                          </button>
                          <StatusBadge status={tech.availability} />
                        </div>
                        <p className="text-body-sm text-on-surface-muted">
                          {tech.teamName} · Skills: {tech.skills.slice(0, 3).join(', ')}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {assignedJobs.length} job(s) scheduled
                    </span>
                  </div>

                  {assignedJobs.length === 0 ? (
                    <div className="px-3 py-2.5 rounded-sm border border-dashed border-outline-strong text-body-sm text-on-surface-muted">
                      Open capacity on {selectedDate}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {assignedJobs.map((job) => {
                        const cust = customers.find((c) => c.id === job.customerId);
                        return (
                          <button
                            key={job.id}
                            type="button"
                            onClick={() => navigate(`/work-orders/${job.id}`)}
                            className="p-3 rounded-sm bg-surface-card border border-outline hover:border-secondary text-left flex flex-col gap-1 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-mono-sm text-secondary">
                                {job.scheduledStart}–{job.scheduledEnd}
                              </span>
                              <StatusBadge status={job.status} />
                            </div>
                            <p className="text-label-md text-on-surface truncate">
                              {job.id} · {job.title}
                            </p>
                            <p className="text-body-sm text-on-surface-muted truncate">{cust?.name}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Assign & Conflict Detection Modal */}
      <Modal
        open={Boolean(assignModalWo)}
        onClose={() => setAssignModalWo(null)}
        title={`Dispatch & Conflict Check — ${assignModalWo?.id ?? ''}`}
        subtitle={assignModalWo?.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignModalWo(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={confirmAssignment}
              disabled={Boolean(accessToken && (availableTechIds === null || availabilityError || !(availableTechIds ?? []).includes(targetTechId)))}
            >
              Confirm Assignment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Select Technician *</span>
            <select
              value={targetTechId}
              onChange={(e) => setTargetTechId(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            >
              {boardTechnicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {t.availability} ({t.skills[0]})
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Date</span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Start Time</span>
              <input
                type="time"
                value={targetStart}
                onChange={(e) => setTargetStart(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
          </div>

          {availabilityError ? (
            <p role="alert" className="text-body-sm text-danger">{availabilityError}</p>
          ) : accessToken && availableTechIds === null ? (
            <p className="text-body-sm text-on-surface-muted">Checking technician availability...</p>
          ) : accessToken && availableTechIds !== null && !availableTechIds.includes(targetTechId) ? (
            <p role="alert" className="text-body-sm text-danger">
              Selected technician is not available for this time slot.
            </p>
          ) : null}

          {conflictEvaluation.hasConflict ? (
            <div className="p-3.5 rounded-sm bg-danger-container text-on-danger-container flex flex-col gap-1.5">
              <div className="flex items-center gap-2 font-label text-label-md">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Dispatch Conflict Detected
              </div>
              <ul className="list-disc pl-5 text-body-sm space-y-1">
                {conflictEvaluation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="p-3 rounded-sm bg-success-container text-on-success-container text-body-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              No overlap, shift-hour, or skill-match conflicts detected.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default DispatchWorkspacePage;
