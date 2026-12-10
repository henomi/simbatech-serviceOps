import React from 'react';
import {ArrowLeft, Building2, ShieldAlert} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, StatusBadge} from '../../components/ui/Primitives';

export const PlatformOrganizationDetailPage: React.FC = () => {
  const {formatCurrency} = useAuth();
  const {organizations, updateOrganizationStatus} = useAppData();
  const {params, navigate} = useRouter();

  const org = organizations.find((o) => o.id === params.id) ?? organizations[0];

  if (!org) {
    return (
      <div className="p-6">
        <p className="text-body-md text-on-surface-muted">Organization not found.</p>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <Button size="sm" variant="ghost" onClick={() => navigate('/admin/organizations')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Organizations
        </Button>
      </div>

      <Card className="p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-sm bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-mono-sm text-secondary">{org.id}</span>
              <StatusBadge status={org.status} pill />
              <StatusBadge status={org.billingStatus} pill />
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface mt-1">{org.name}</h1>
            <p className="text-body-sm text-on-surface-muted">
              {org.domain} · {org.industry} · {org.city}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {org.status === 'Pending' || org.status === 'Suspended' ? (
            <Button
              variant="primary"
              onClick={() => updateOrganizationStatus(org.id, 'Active', 'Approved / Reactivated by Super Admin')}
            >
              {org.status === 'Pending' ? 'Approve & Activate' : 'Reactivate Tenant'}
            </Button>
          ) : null}
          {org.status === 'Active' ? (
            <Button
              variant="danger"
              onClick={() => updateOrganizationStatus(org.id, 'Suspended', 'Suspended via Platform Governance')}
            >
              Suspend Tenant
            </Button>
          ) : null}
          {org.status !== 'Deactivated' ? (
            <Button
              variant="secondary"
              onClick={() => updateOrganizationStatus(org.id, 'Deactivated', 'Archived tenant')}
            >
              Deactivate
            </Button>
          ) : null}
        </div>
      </Card>

      <div className="p-3.5 rounded-md bg-primary-tint border border-outline flex items-center gap-2.5 text-body-sm text-on-primary-tint">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <span>
          Zero-Trust Tenant Isolation Enforced: Platform Super Admin inspects organization metadata & subscription telemetry only—tenant work orders, customer records, and reports remain strictly isolated.
        </span>
      </div>

      <Card className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div>
          <p className="text-label-sm text-on-surface-muted">Organization Owner</p>
          <p className="text-body-md text-on-surface font-medium mt-0.5">{org.ownerName}</p>
          <p className="text-body-sm text-on-surface-muted">{org.ownerEmail}</p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-muted">Owner Phone</p>
          <p className="text-body-md text-on-surface mt-0.5">{org.ownerPhone}</p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-muted">Subscription Plan</p>
          <p className="text-body-md text-on-surface mt-0.5">
            {org.plan} · {formatCurrency(org.monthlyFeeEtb)}/mo
          </p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-muted">Seat Utilization</p>
          <p className="font-mono text-mono-sm text-on-surface tabular-nums mt-0.5">
            {org.seatsUsed} / {org.seatsTotal} seats
          </p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-muted">Renewal Date</p>
          <p className="text-body-md text-on-surface tabular-nums mt-0.5">{org.renewalDate}</p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-muted">Provisioned Branches</p>
          <p className="text-body-md text-on-surface mt-0.5">{org.branches.join(', ')}</p>
        </div>
      </Card>
    </div>
  );
};

export default PlatformOrganizationDetailPage;
