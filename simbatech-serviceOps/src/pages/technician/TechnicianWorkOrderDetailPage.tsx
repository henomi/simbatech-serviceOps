import React, {useEffect, useState} from 'react';
import {ArrowLeft, Building2, Cpu, MapPin, Phone, Play} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, PriorityBadge, StatusBadge} from '../../components/ui/Primitives';

export const TechnicianWorkOrderDetailPage: React.FC = () => {
  const {accessToken} = useAuth();
  const {
    workOrders,
    customers,
    locations,
    assets,
    startFieldWork,
    pauseFieldWork,
    resumeFieldWork,
    completeFieldWork,
    getWorkOrder,
  } = useAppData();
  const {params, navigate} = useRouter();

  const wo = workOrders.find((w) => w.id === params.id);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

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

  const cust = customers.find((c) => c.id === wo.customerId);
  const loc = locations.find((l) => l.id === wo.locationId);
  const asset = assets.find((a) => a.id === wo.assetId);

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto flex flex-col gap-4">
      {actionError ? <p role="alert" className="text-body-sm text-danger">{actionError}</p> : null}
      <div>
        <Button size="sm" variant="ghost" onClick={() => navigate('/technician/dashboard')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Assignments
        </Button>
      </div>

      <Card className="p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
          <div className="flex items-center gap-2">
            <PriorityBadge priority={wo.priority} />
            <StatusBadge status={wo.status} />
          </div>
        </div>
        <h1 className="font-headline text-headline-md text-on-surface">{wo.title}</h1>
        <p className="text-body-md text-on-surface-muted">{wo.description}</p>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4 flex flex-col gap-2.5 text-body-sm">
          <h2 className="font-title text-title-md text-on-surface">Customer & Site Access</h2>
          <p className="flex items-center gap-2 text-on-surface font-medium">
            <Building2 className="w-4 h-4 text-secondary shrink-0" />
            {cust?.name}
          </p>
          <p className="flex items-start gap-2 text-on-surface">
            <MapPin className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
            <span>
              {loc?.name} — {loc?.address}, {loc?.city}
            </span>
          </p>
          <p className="font-mono text-mono-sm text-on-surface-muted">GPS: {loc?.gps}</p>
          <p className="flex items-center gap-2 text-on-surface">
            <Phone className="w-4 h-4 text-secondary shrink-0" />
            {loc?.contactPerson} ({loc?.contactPhone})
          </p>
          <div className="p-2.5 rounded-sm bg-surface-subtle border border-outline text-on-surface">
            <strong>Access Note:</strong> {loc?.accessInstructions}
          </div>
        </Card>

        <Card className="p-4 flex flex-col gap-2.5 text-body-sm">
          <h2 className="font-title text-title-md text-on-surface">Target Equipment</h2>
          {asset ? (
            <>
              <p className="flex items-center gap-2 text-on-surface font-medium">
                <Cpu className="w-4 h-4 text-secondary shrink-0" />
                {asset.name}
              </p>
              <p className="text-on-surface-muted">
                {asset.manufacturer} · Model {asset.model}
              </p>
              <p className="font-mono text-mono-sm text-on-surface">Serial: {asset.serialNumber}</p>
              <StatusBadge status={asset.warrantyStatus} />
            </>
          ) : (
            <p className="text-on-surface-muted">General facility scope.</p>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          className="flex-1 justify-center py-2.5"
          onClick={async () => {
            if (['Assigned', 'Accepted', 'Scheduled'].includes(wo.status)) {
              try {
                await startFieldWork(wo.id);
              } catch (error) {
                setActionError(error instanceof Error ? error.message : 'Unable to start work order.');
                return;
              }
            } else if (wo.status === 'On Hold') {
              try {
                await resumeFieldWork(wo.id);
              } catch (error) {
                setActionError(error instanceof Error ? error.message : 'Unable to resume work order.');
                return;
              }
            }
            navigate(`/technician/work-orders/${wo.id}/execute`);
          }}
        >
          <Play className="w-4 h-4" />
          {wo.status === 'On Hold' ? 'Resume Work' : 'Open Work Execution & Field Report'}
        </Button>
        {wo.status === 'In Progress' ? (
          <>
            <Button
              variant="secondary"
              onClick={() => pauseFieldWork(wo.id).catch((error: unknown) =>
                setActionError(error instanceof Error ? error.message : 'Unable to pause work order.'))}
            >
              Pause Work
            </Button>
            <Button
              variant="secondary"
              onClick={() => completeFieldWork(wo.id).catch((error: unknown) =>
                setActionError(error instanceof Error ? error.message : 'Unable to complete work order.'))}
            >
              Complete Work
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
};

export default TechnicianWorkOrderDetailPage;
