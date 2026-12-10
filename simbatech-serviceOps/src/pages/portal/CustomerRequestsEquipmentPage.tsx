import React, {useMemo, useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {Card, PriorityBadge, StatusBadge, Tabs} from '../../components/ui/Primitives';

export const CustomerRequestsEquipmentPage: React.FC = () => {
  const {currentUser} = useAuth();
  const {serviceRequests, workOrders, assets, locations, technicians} = useAppData();

  const custId = currentUser?.customerId ?? 'CUST-2026-0104';
  const [activeTab, setActiveTab] = useState('requests');

  const myRequests = useMemo(() => serviceRequests.filter((r) => r.customerId === custId), [serviceRequests, custId]);
  const myWorkOrders = useMemo(() => workOrders.filter((w) => w.customerId === custId), [workOrders, custId]);
  const myAssets = useMemo(() => assets.filter((a) => a.customerId === custId), [assets, custId]);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">My Requests & Equipment</h1>
        <p className="text-body-md text-on-surface-muted">
          Track submitted service tickets, technician appointments, and registered equipment across your sites.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 pt-4">
          <Tabs
            activeId={activeTab}
            onChange={setActiveTab}
            tabs={[
              {id: 'requests', label: 'Service Requests', count: myRequests.length},
              {id: 'appointments', label: 'Technician Visits', count: myWorkOrders.length},
              {id: 'equipment', label: 'Registered Equipment', count: myAssets.length},
            ]}
          />
        </div>

        {activeTab === 'requests' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-4 py-3 text-label-md text-on-surface">Request #</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Summary</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Branch</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Priority</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Status</th>
                  <th className="px-4 py-3 text-label-md text-on-surface">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {myRequests.map((sr) => {
                  const loc = locations.find((l) => l.id === sr.locationId);
                  return (
                    <tr key={sr.id} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3 font-mono text-mono-sm text-secondary">{sr.id}</td>
                      <td className="px-4 py-3 text-body-sm text-on-surface font-medium">{sr.title}</td>
                      <td className="px-4 py-3 text-body-sm text-on-surface-muted">{loc?.name}</td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={sr.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={sr.status} />
                      </td>
                      <td className="px-4 py-3 text-body-sm text-on-surface-muted tabular-nums">{sr.submittedAt}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {activeTab === 'appointments' ? (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {myWorkOrders.map((wo) => {
              const loc = locations.find((l) => l.id === wo.locationId);
              const tech = technicians.find((t) => t.id === wo.assignedTechId);
              return (
                <div key={wo.id} className="p-4 rounded-sm border border-outline bg-surface flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-secondary">{wo.id}</span>
                    <StatusBadge status={wo.status} />
                  </div>
                  <p className="text-label-md text-on-surface">{wo.title}</p>
                  <p className="text-body-sm text-on-surface-muted">
                    {loc?.name} · {wo.scheduledDate} {wo.scheduledStart}–{wo.scheduledEnd}
                  </p>
                  <p className="text-body-sm text-on-surface">Assigned Engineer: {tech?.name ?? 'Pending Dispatch'}</p>
                </div>
              );
            })}
          </div>
        ) : null}

        {activeTab === 'equipment' ? (
          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {myAssets.map((a) => {
              const loc = locations.find((l) => l.id === a.locationId);
              return (
                <div key={a.id} className="p-4 rounded-sm border border-outline bg-surface flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-secondary">{a.id}</span>
                    <StatusBadge status={a.warrantyStatus} />
                  </div>
                  <p className="text-label-md text-on-surface">{a.name}</p>
                  <p className="text-body-sm text-on-surface-muted">
                    {a.manufacturer} · SN {a.serialNumber}
                  </p>
                  <p className="text-body-sm text-on-surface-muted">Branch: {loc?.name}</p>
                  <p className="text-label-sm text-on-surface mt-auto pt-2 border-t border-outline">
                    Warranty Valid Until: {a.warrantyExpiration}
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}
      </Card>
    </div>
  );
};

export default CustomerRequestsEquipmentPage;
