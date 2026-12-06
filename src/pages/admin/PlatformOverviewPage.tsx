import React from 'react';
import {Activity, Building2, CheckCircle2, Plug, ShieldCheck, Users} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, KpiCard, StatusBadge} from '../../components/ui/Primitives';

export const PlatformOverviewPage: React.FC = () => {
  const {formatCurrency} = useAuth();
  const {organizations, integrations, updateOrganizationStatus} = useAppData();
  const {navigate} = useRouter();

  const activeOrgs = organizations.filter((o) => o.status === 'Active').length;
  const pendingOrgs = organizations.filter((o) => o.status === 'Pending');
  const totalSeatsUsed = organizations.reduce((sum, o) => sum + o.seatsUsed, 0);
  const mrrEtb = organizations
    .filter((o) => o.status === 'Active')
    .reduce((sum, o) => sum + o.monthlyFeeEtb, 0);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Platform Control Overview</h1>
          <p className="text-body-md text-on-surface-muted">
            Global tenant governance, SaaS subscription health, and infrastructure integrations. Tenant operational records remain zero-trust isolated.
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate('/admin/organizations')}>
          Manage All Organizations
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Active Tenant Organizations"
          value={activeOrgs}
          sublabel={`${organizations.length} total tenants`}
          tone="secondary"
          icon={<Building2 className="w-5 h-5" />}
          onClick={() => navigate('/admin/organizations')}
        />
        <KpiCard
          label="Pending Onboarding"
          value={pendingOrgs.length}
          sublabel="Awaiting Super Admin approval"
          tone="warning"
          icon={<ShieldCheck className="w-5 h-5" />}
        />
        <KpiCard
          label="Total Active Seats"
          value={totalSeatsUsed}
          sublabel="Across isolated schemas"
          tone="neutral"
          icon={<Users className="w-5 h-5" />}
        />
        <KpiCard
          label="Monthly Recurring Revenue"
          value={formatCurrency(mrrEtb)}
          sublabel="Platform subscription billing"
          tone="success"
          icon={<Activity className="w-5 h-5" />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Pending Organization Registration Requests ({pendingOrgs.length})
            </h2>
          </div>

          {pendingOrgs.length === 0 ? (
            <div className="p-5 rounded-sm bg-surface border border-outline text-body-sm text-on-surface-muted flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-success" />
              No pending tenant registration requests in queue.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {pendingOrgs.map((org) => (
                <div
                  key={org.id}
                  className="p-4 rounded-sm border border-outline bg-surface flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-secondary">{org.id}</span>
                      <StatusBadge status={org.status} />
                    </div>
                    <p className="text-label-lg text-on-surface mt-1">{org.name}</p>
                    <p className="text-body-sm text-on-surface-muted">
                      Owner: {org.ownerName} ({org.ownerEmail}) · {org.city} · {org.plan}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/admin/organizations/${org.id}`)}
                    >
                      Inspect
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => updateOrganizationStatus(org.id, 'Deactivated', 'Declined during onboarding')}
                    >
                      Decline
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => updateOrganizationStatus(org.id, 'Active', 'Verified & approved')}
                    >
                      Approve
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="xl:col-span-5 p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Plug className="w-4 h-4 text-secondary" />
            <h2 className="font-headline text-headline-sm text-on-surface">Platform Integrations Health</h2>
          </div>
          <div className="flex flex-col gap-3">
            {integrations.map((intg) => (
              <div
                key={intg.id}
                className="p-3.5 rounded-sm border border-outline bg-surface flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-label-md text-on-surface truncate">{intg.name}</p>
                  <p className="text-body-sm text-on-surface-muted truncate">
                    {intg.provider} · {intg.uptimePct}% uptime
                  </p>
                </div>
                <StatusBadge status={intg.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default PlatformOverviewPage;
