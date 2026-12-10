import React, {useMemo, useState} from 'react';
import {Bell, CheckCheck} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, EmptyState, StatusBadge} from '../../components/ui/Primitives';

export const NotificationsPage: React.FC = () => {
  const {currentUser} = useAuth();
  const {notifications, markNotificationRead, markAllNotificationsRead} = useAppData();
  const {navigate} = useRouter();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const role = currentUser?.role ?? 'org_owner';

  const scoped = useMemo(() => {
    return notifications.filter((n) => {
      if (n.roleScope && !n.roleScope.includes(role)) return false;
      if (role === 'customer' && n.customerId && n.customerId !== currentUser?.customerId) return false;
      if (filter === 'unread' && n.read) return false;
      return true;
    });
  }, [notifications, role, currentUser, filter]);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Unified Alert Center</h1>
          <p className="text-body-md text-on-surface-muted">
            Real-time role-scoped notifications for assignments, SLA escalations, report approvals, and portal updates.
          </p>
        </div>
        <Button variant="secondary" onClick={markAllNotificationsRead}>
          <CheckCheck className="w-4 h-4" />
          Mark All Read
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" variant={filter === 'all' ? 'primary' : 'secondary'} onClick={() => setFilter('all')}>
          All Alerts
        </Button>
        <Button size="sm" variant={filter === 'unread' ? 'primary' : 'secondary'} onClick={() => setFilter('unread')}>
          Unread Only
        </Button>
      </div>

      <Card className="divide-y divide-outline overflow-hidden">
        {scoped.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-5 h-5" />}
            title="You are all caught up"
            description="No unread operational notifications for your role."
          />
        ) : (
          scoped.map((item) => (
            <div
              key={item.id}
              className={`p-4 flex flex-wrap items-center justify-between gap-4 ${
                item.read ? 'bg-surface-card' : 'bg-secondary-tint/40'
              }`}
            >
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-xs bg-surface-subtle border border-outline text-label-sm text-on-surface">
                    {item.category}
                  </span>
                  <StatusBadge
                    status={
                      item.severity === 'danger'
                        ? 'Breached'
                        : item.severity === 'warning'
                          ? 'At Risk'
                          : item.severity === 'success'
                            ? 'Approved'
                            : 'Open'
                    }
                  />
                  {!item.read ? (
                    <span className="w-2 h-2 rounded-full bg-secondary" aria-label="Unread" />
                  ) : null}
                </div>
                <p className="text-label-lg text-on-surface">{item.title}</p>
                <p className="text-body-sm text-on-surface-muted">{item.message}</p>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{item.timestamp}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!item.read ? (
                  <Button size="sm" variant="ghost" onClick={() => markNotificationRead(item.id)}>
                    Mark Read
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    markNotificationRead(item.id);
                    navigate(item.targetRoute);
                  }}
                >
                  Open
                </Button>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
};

export default NotificationsPage;
