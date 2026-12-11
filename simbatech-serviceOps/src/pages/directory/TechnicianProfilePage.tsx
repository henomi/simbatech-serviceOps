import React, {useEffect, useState} from 'react';
import {ArrowLeft, Award, CheckCircle2, Star} from 'lucide-react';
import {Technician, WorkOrder} from '../../types/domain';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, KpiCard, StatusBadge} from '../../components/ui/Primitives';
import {
  getTechnician,
  getTechnicianPerformance,
  getTechnicianWorkOrders,
  mapBackendTechnician,
  mapTechnicianWorkOrders,
} from '../../api/technicians';

export const TechnicianProfilePage: React.FC = () => {
  const {accessToken} = useAuth();
  const {technicians, workOrders, customers} = useAppData();
  const {params, navigate} = useRouter();
  const [remoteTechnician, setRemoteTechnician] = useState<Technician | null>(null);
  const [remoteWorkOrders, setRemoteWorkOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(Boolean(accessToken));
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!accessToken || !params.id) {
      setLoading(false);
      setRemoteTechnician(null);
      setRemoteWorkOrders([]);
      setLoadError('');
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError('');
    void Promise.all([
      getTechnician(accessToken, params.id),
      getTechnicianPerformance(accessToken, params.id),
      getTechnicianWorkOrders(accessToken, params.id),
    ])
      .then(([backendTechnician, performance, assignedWorkOrders]) => {
        if (!active) return;
        setRemoteTechnician(mapBackendTechnician({
          ...backendTechnician,
          active_jobs_count: performance.active_jobs_count,
          completed_month_count: performance.completed_month_count,
          first_time_fix_rate: performance.first_time_fix_rate,
          avg_rating: performance.avg_rating,
          utilization_pct: performance.utilization_pct,
        }));
        setRemoteWorkOrders(mapTechnicianWorkOrders(assignedWorkOrders));
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load technician profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, params.id]);

  const tech = accessToken
    ? remoteTechnician
    : technicians.find((t) => t.id === params.id) ?? technicians[0];

  if (loading) {
    return <div className="p-6 text-body-md text-on-surface-muted">Loading technician profile...</div>;
  }

  if (loadError) {
    return (
      <div className="p-6">
        <p role="alert" className="text-body-md text-danger">{loadError}</p>
        <Button size="sm" variant="ghost" onClick={() => navigate('/technicians')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Technicians
        </Button>
      </div>
    );
  }

  if (!tech) {
    return (
      <div className="p-6">
        <p className="text-body-md text-on-surface-muted">Technician not found.</p>
      </div>
    );
  }

  const assignedJobs = accessToken
    ? remoteWorkOrders
    : workOrders.filter((w) => w.assignedTechId === tech.id);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <Button size="sm" variant="ghost" onClick={() => navigate('/technicians')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Technicians
        </Button>
      </div>

      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-headline-sm shrink-0">
            {tech.initials}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-headline text-headline-lg text-on-surface">{tech.name}</h1>
              <StatusBadge status={tech.availability} />
            </div>
            <p className="text-body-sm text-on-surface-muted">
              {tech.teamName} · {tech.city} · {tech.phone} · {tech.email}
            </p>
          </div>
        </div>
        <Button variant="primary" onClick={() => navigate('/dispatch')}>
          Open in Dispatch
        </Button>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Active Work Orders" value={tech.activeJobsCount} tone="secondary" />
        <KpiCard label="Completed (30d)" value={tech.completedMonthCount} tone="success" icon={<CheckCircle2 className="w-5 h-5" />} />
        <KpiCard label="First-Time Fix Rate" value={`${tech.firstTimeFixRate}%`} tone="success" />
        <KpiCard label="Customer Rating" value={`${tech.avgRating} / 5.0`} tone="warning" icon={<Star className="w-5 h-5" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">Skills & Certifications</h2>
          <div className="flex flex-wrap gap-1.5">
            {tech.skills.map((s) => (
              <span key={s} className="px-2.5 py-1 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
                {s}
              </span>
            ))}
          </div>
          <div className="pt-3 border-t border-outline flex flex-col gap-2">
            <p className="text-label-md text-on-surface">Verified Credentials</p>
            {tech.certifications.map((cert) => (
              <div key={cert} className="flex items-center gap-2 text-body-sm text-on-surface">
                <Award className="w-4 h-4 text-accent shrink-0" />
                <span>{cert}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-8 p-5 flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Assigned Work Orders ({assignedJobs.length})
          </h2>
          <div className="flex flex-col gap-2.5">
            {assignedJobs.map((wo) => {
              const cust = customers.find((c) => c.id === wo.customerId);
              return (
                <button
                  key={wo.id}
                  type="button"
                  onClick={() => navigate(`/work-orders/${wo.id}`)}
                  className="p-3.5 rounded-sm border border-outline bg-surface hover:border-secondary text-left flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
                    <p className="text-label-md text-on-surface">{wo.title}</p>
                    <p className="text-body-sm text-on-surface-muted">
                      {cust?.name} · {wo.scheduledDate} {wo.scheduledStart}–{wo.scheduledEnd}
                    </p>
                  </div>
                  <StatusBadge status={wo.status} />
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default TechnicianProfilePage;
