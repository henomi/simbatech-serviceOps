import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Building,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Cpu,
  FileCheck,
  Globe,
  HardHat,
  History,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquarePlus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {useTheme} from '../../context/ThemeContext';
import {ROLE_METADATA} from '../../data/seedData';
import {CurrencyCode, ModuleKey, RoleKey} from '../../types/domain';
import {Modal} from '../ui/Primitives';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  module: ModuleKey;
  badge?: string;
}

const ALL_ROLE_KEYS: RoleKey[] = [
  'org_owner',
  'ops_manager',
  'dispatcher',
  'supervisor',
  'technician',
  'customer',
  'super_admin',
];

export const AppShell: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {
    currentUser,
    currentCompany,
    currency,
    setCurrency,
    activeBranch,
    setActiveBranch,
    signInAsRole,
    signOut,
    hasPermission,
  } = useAuth();
  const {notifications, organizations, workOrders, serviceRequests, customers, assets, technicians} = useAppData();
  const {pathname, evaluation, navigate} = useRouter();
  const {theme, toggleTheme} = useTheme();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  const role = currentUser?.role ?? 'org_owner';
  const isSuperAdmin = role === 'super_admin';
  const isCustomer = role === 'customer';
  const isTechnician = role === 'technician';

  const navItems: NavItem[] = useMemo(() => {
    if (isSuperAdmin) {
      return [
        {label: 'Platform Overview', to: '/admin/overview', icon: <Globe className="w-4 h-4 shrink-0" />, module: 'platform_admin'},
        {label: 'Organizations', to: '/admin/organizations', icon: <Building2 className="w-4 h-4 shrink-0" />, module: 'platform_admin'},
        {label: 'Security & Audit', to: '/audit-logs', icon: <History className="w-4 h-4 shrink-0" />, module: 'audit_logs'},
        {label: 'Notifications', to: '/notifications', icon: <Bell className="w-4 h-4 shrink-0" />, module: 'notifications'},
      ];
    }

    if (isCustomer) {
      return [
        {label: 'Portal Overview', to: '/portal/dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" />, module: 'customer_portal', badge: 'Phase 2'},
        {label: 'Requests & Equipment', to: '/portal/requests-equipment', icon: <Cpu className="w-4 h-4 shrink-0" />, module: 'customer_portal'},
        {label: 'Reports & Feedback', to: '/portal/reports-feedback', icon: <FileCheck className="w-4 h-4 shrink-0" />, module: 'customer_portal'},
        {label: 'Notifications', to: '/notifications', icon: <Bell className="w-4 h-4 shrink-0" />, module: 'notifications'},
      ];
    }

    if (isTechnician) {
      return [
        {label: 'My Assignments', to: '/technician/dashboard', icon: <ClipboardList className="w-4 h-4 shrink-0" />, module: 'work_orders'},
        {label: 'Notifications', to: '/notifications', icon: <Bell className="w-4 h-4 shrink-0" />, module: 'notifications'},
      ];
    }

    const candidateItems: NavItem[] = [
      {label: 'Dashboard', to: '/dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" />, module: 'dashboard'},
      {label: 'Service Requests', to: '/service-requests', icon: <Inbox className="w-4 h-4 shrink-0" />, module: 'service_requests'},
      {label: 'Work Orders', to: '/work-orders', icon: <ClipboardList className="w-4 h-4 shrink-0" />, module: 'work_orders'},
      {label: 'Dispatch', to: '/dispatch', icon: <MapPin className="w-4 h-4 shrink-0" />, module: 'dispatch'},
      {label: 'Customers', to: '/customers', icon: <Building className="w-4 h-4 shrink-0" />, module: 'customers'},
      {label: 'Assets', to: '/assets', icon: <Cpu className="w-4 h-4 shrink-0" />, module: 'assets'},
      {label: 'Technicians', to: '/technicians', icon: <HardHat className="w-4 h-4 shrink-0" />, module: 'technicians'},
      {label: 'Teams', to: '/teams', icon: <Users className="w-4 h-4 shrink-0" />, module: 'teams'},
      {label: 'Service Reports', to: '/service-reports', icon: <FileCheck className="w-4 h-4 shrink-0" />, module: 'service_reports'},
      {label: 'Preventive Maint.', to: '/preventive-maintenance', icon: <CalendarClock className="w-4 h-4 shrink-0" />, module: 'preventive_maintenance', badge: 'Phase 2'},
      {label: 'SLA Management', to: '/sla-management', icon: <ShieldCheck className="w-4 h-4 shrink-0" />, module: 'sla_management', badge: 'Phase 2'},
      {label: 'Analytics', to: '/analytics', icon: <BarChart3 className="w-4 h-4 shrink-0" />, module: 'analytics'},
      {label: 'Users & Access', to: '/users', icon: <Shield className="w-4 h-4 shrink-0" />, module: 'users_roles'},
      {label: 'Role Matrix', to: '/roles-matrix', icon: <KeyRound className="w-4 h-4 shrink-0" />, module: 'users_roles'},
      {label: 'Settings', to: '/settings', icon: <Settings className="w-4 h-4 shrink-0" />, module: 'settings'},
      {label: 'Audit Logs', to: '/audit-logs', icon: <History className="w-4 h-4 shrink-0" />, module: 'audit_logs'},
      {label: 'Notifications', to: '/notifications', icon: <Bell className="w-4 h-4 shrink-0" />, module: 'notifications'},
    ];

    return candidateItems.filter((item) => hasPermission(item.module, 'view'));
  }, [isSuperAdmin, isCustomer, isTechnician, hasPermission]);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => {
      if (n.read) return false;
      if (n.roleScope && !n.roleScope.includes(role)) return false;
      if (isCustomer && n.customerId && n.customerId !== currentUser?.customerId) return false;
      return true;
    }).length;
  }, [notifications, role, isCustomer, currentUser]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const items: {id: string; title: string; subtitle: string; type: string; to: string}[] = [];

    if (isSuperAdmin) {
      organizations.forEach((o) => {
        if (o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q)) {
          items.push({
            id: o.id,
            title: o.name,
            subtitle: `${o.id} · ${o.status} · ${o.plan}`,
            type: 'Organization',
            to: `/admin/organizations/${o.id}`,
          });
        }
      });
      return items.slice(0, 8);
    }

    if (isCustomer) {
      const custId = currentUser?.customerId ?? 'CUST-2026-0104';
      serviceRequests
        .filter((r) => r.customerId === custId)
        .forEach((r) => {
          if (r.title.toLowerCase().includes(q) || r.id.toLowerCase().includes(q)) {
            items.push({
              id: r.id,
              title: r.title,
              subtitle: `${r.id} · ${r.status}`,
              type: 'Request',
              to: '/portal/requests-equipment',
            });
          }
        });
      assets
        .filter((a) => a.customerId === custId)
        .forEach((a) => {
          if (a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)) {
            items.push({
              id: a.id,
              title: a.name,
              subtitle: `${a.id} · ${a.serialNumber}`,
              type: 'Asset',
              to: '/portal/requests-equipment',
            });
          }
        });
      return items.slice(0, 8);
    }

    workOrders.forEach((w) => {
      if (w.id.toLowerCase().includes(q) || w.title.toLowerCase().includes(q)) {
        items.push({
          id: w.id,
          title: w.title,
          subtitle: `${w.id} · ${w.status}`,
          type: 'Work Order',
          to: isTechnician ? `/technician/work-orders/${w.id}` : `/work-orders/${w.id}`,
        });
      }
    });
    if (!isTechnician) {
      serviceRequests.forEach((sr) => {
        if (sr.id.toLowerCase().includes(q) || sr.title.toLowerCase().includes(q)) {
          items.push({
            id: sr.id,
            title: sr.title,
            subtitle: `${sr.id} · ${sr.status}`,
            type: 'Service Request',
            to: `/service-requests/${sr.id}`,
          });
        }
      });
      customers.forEach((c) => {
        if (c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) {
          items.push({
            id: c.id,
            title: c.name,
            subtitle: `${c.id} · ${c.city}`,
            type: 'Customer',
            to: `/customers/${c.id}`,
          });
        }
      });
      assets.forEach((a) => {
        if (a.name.toLowerCase().includes(q) || a.serialNumber.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)) {
          items.push({
            id: a.id,
            title: a.name,
            subtitle: `${a.id} · SN ${a.serialNumber}`,
            type: 'Asset',
            to: `/assets/${a.id}`,
          });
        }
      });
      technicians.forEach((t) => {
        if (t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)) {
          items.push({
            id: t.id,
            title: t.name,
            subtitle: `${t.teamName} · ${t.availability}`,
            type: 'Technician',
            to: `/technicians/${t.id}`,
          });
        }
      });
    }
    return items.slice(0, 10);
  }, [searchQuery, isSuperAdmin, isCustomer, isTechnician, organizations, currentUser, serviceRequests, assets, workOrders, customers, technicians]);

  const currentRouteMeta = evaluation.status === 'ok' ? evaluation.matched.route : null;
  const roleLabel = ROLE_METADATA[role].label;

  const isNavActive = (to: string) => {
    if (pathname === to) return true;
    if (to !== '/' && pathname.startsWith(`${to}/`)) return true;
    return false;
  };

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Mobile Sidebar Drawer Backdrop */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Left Navigation Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-20 h-screen bg-brand text-on-brand border-r border-brand-container flex flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-60'
        } w-64 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-brand-container shrink-0">
          <button
            type="button"
            onClick={() => navigate(ROLE_METADATA[role].defaultRoute)}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <div className="w-8 h-8 rounded-sm bg-secondary flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-on-secondary" aria-hidden="true" />
            </div>
            {!sidebarCollapsed ? (
              <div className="truncate">
                <p className="font-title text-title-md text-on-brand truncate leading-tight">Simbatech</p>
                <p className="font-label text-label-sm text-on-brand-container truncate leading-tight">
                  {isSuperAdmin ? 'Platform Admin' : isCustomer ? 'Customer Portal' : 'ServiceOps'}
                </p>
              </div>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-sm text-on-brand-container hover:bg-brand-container hover:text-on-brand transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-sm text-on-brand-container hover:bg-brand-container"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 px-2.5 py-3 flex flex-col gap-1 overflow-y-auto" aria-label="Workspace menu">
          {navItems.map((item) => {
            const active = isNavActive(item.to);
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => navigate(item.to)}
                aria-current={active ? 'page' : undefined}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-sm text-label-md font-label transition-colors ${
                  active
                    ? 'bg-secondary text-on-secondary'
                    : 'text-on-brand-container hover:bg-brand-container hover:text-on-brand'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                </span>
                {!sidebarCollapsed && item.badge ? (
                  <span className="px-1.5 py-0.5 rounded-xs bg-accent text-on-accent text-[10px] font-label leading-none shrink-0">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed ? (
          <div className="px-3 py-3 border-t border-brand-container shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-md text-on-brand-container truncate">
                {currentCompany?.name ??
                  (isSuperAdmin
                    ? 'SaaS Control Plane'
                    : isCustomer
                      ? 'Awash Bank S.C.'
                      : 'Simbatech Trading PLC')}
              </span>
              <span className="px-1.5 py-0.5 rounded-xs bg-accent text-on-accent text-label-sm font-label shrink-0">
                {isSuperAdmin ? 'Isolated' : isCustomer ? 'Portal' : 'MVP'}
              </span>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Utility Bar */}
        <header className="h-14 bg-surface-card border-b border-outline px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-sm text-on-surface hover:bg-surface-subtle"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            {isSuperAdmin ? (
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <span className="text-label-md font-label text-on-surface truncate">
                  Global Platform Control Plane
                </span>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm font-label whitespace-nowrap">
                  Zero-Trust Isolated
                </span>
              </div>
            ) : isCustomer ? (
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                <span className="text-label-md font-label text-on-surface truncate">
                  Awash Bank S.C. · Customer Self-Service Portal
                </span>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <Building2 className="w-4 h-4 text-on-surface-muted" aria-hidden="true" />
                <select
                  aria-label="Switch organization branch"
                  value={activeBranch}
                  onChange={(e) => setActiveBranch(e.target.value)}
                  className="py-1 pl-2 pr-7 rounded-sm bg-surface border border-outline-strong text-label-md font-label text-on-surface focus:border-secondary focus:outline-none"
                >
                  <option>Simbatech Trading PLC — Addis Ababa HQ</option>
                  <option>Simbatech Trading PLC — Adama Depot</option>
                  <option>Simbatech Trading PLC — Hawassa Hub</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden md:flex items-center justify-between gap-3 flex-1 max-w-sm px-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface-muted hover:border-secondary transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Search work orders, requests, assets...</span>
              </span>
              <span className="font-mono text-mono-sm text-on-surface px-1.5 py-0.5 rounded-xs bg-surface-subtle border border-outline shrink-0">
                ⌘K
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-sm bg-surface border border-outline text-on-surface hover:bg-surface-subtle"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>

            {!isCustomer ? (
              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="py-1.5 pl-2 pr-6 rounded-sm bg-surface border border-outline-strong text-label-md font-mono text-on-surface focus:border-secondary focus:outline-none"
              >
                <option value="ETB">ETB</option>
                <option value="USD">USD</option>
              </select>
            ) : null}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-sm bg-surface border border-outline text-on-surface hover:bg-surface-subtle transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-warning" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-on-surface" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-sm bg-surface border border-outline text-on-surface hover:bg-surface-subtle transition-colors"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-danger text-on-danger text-label-sm tabular-nums">
                  {unreadCount}
                </span>
              ) : null}
            </button>

            {/* User Profile + Instant Role Switcher */}
            <div className="relative pl-2 sm:pl-3 border-l border-outline">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2 rounded-sm p-1 hover:bg-surface-subtle transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                  {currentUser?.initials ?? 'US'}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="font-label text-label-md text-on-surface leading-tight">
                    {currentUser?.fullName ?? 'Guest'}
                  </p>
                  <p className="text-body-sm text-on-surface-muted leading-tight">{roleLabel}</p>
                </div>
                <ChevronDown className="w-4 h-4 text-on-surface-muted hidden sm:block" aria-hidden="true" />
              </button>

              {profileMenuOpen ? (
                <div className="absolute right-0 mt-2 w-72 bg-surface-card border border-outline rounded-md shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-outline bg-surface-subtle">
                    <p className="text-label-md font-label text-on-surface">{currentUser?.fullName}</p>
                    <p className="text-body-sm text-on-surface-muted truncate">{currentUser?.email}</p>
                  </div>

                  <div className="px-3 py-2 border-b border-outline">
                    <p className="px-2 py-1 text-label-sm text-on-surface-muted uppercase tracking-wider">
                      Switch Active Role (RBAC Preview)
                    </p>
                    <div className="flex flex-col gap-0.5 max-h-64 overflow-y-auto">
                      {ALL_ROLE_KEYS.map((rk) => {
                        const meta = ROLE_METADATA[rk];
                        const isSelected = rk === role;
                        return (
                          <button
                            key={rk}
                            type="button"
                            onClick={() => {
                              signInAsRole(rk);
                              setProfileMenuOpen(false);
                              navigate(meta.defaultRoute);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-left text-body-sm transition-colors ${
                              isSelected
                                ? 'bg-secondary-tint text-secondary font-medium'
                                : 'text-on-surface hover:bg-surface-subtle'
                            }`}
                          >
                            <span className="truncate">{meta.label}</span>
                            {isSelected ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-2 flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void signOut().catch((error: unknown) => {
                          console.error('Backend sign out failed:', error);
                        });
                        navigate('/sign-in');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-sm text-body-sm text-danger hover:bg-danger-container/40 transition-colors"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Breadcrumb Strip */}
        <div className="h-10 bg-surface-card border-b border-outline px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-body-sm min-w-0">
            <span className="text-on-surface-muted truncate">
              {currentRouteMeta?.breadcrumbGroup ?? 'Simbatech ServiceOps'}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-on-surface-muted shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface truncate">
              {currentRouteMeta?.label ?? 'Workspace'}
            </span>
          </nav>
          <span className="text-body-sm text-on-surface-muted tabular-nums shrink-0">
            Friday, 04 Dec 2026
          </span>
        </div>

        {/* Viewport Content */}
        <main className={`flex-1 min-w-0 ${isTechnician ? 'pb-20 md:pb-6' : ''}`}>{children}</main>

        {/* Mobile Thumb-Zone Bottom Bar for Field Technician Role */}
        {isTechnician ? (
          <nav
            aria-label="Technician mobile quick navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-surface-card border-t border-outline grid grid-cols-3"
          >
            <button
              type="button"
              onClick={() => navigate('/technician/dashboard')}
              className={`flex flex-col items-center justify-center gap-1 text-label-sm ${
                pathname === '/technician/dashboard' ? 'text-secondary font-semibold' : 'text-on-surface-muted'
              }`}
            >
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
              <span>Assignments</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/technician/work-orders/WO-2026-0418/execute')}
              className={`flex flex-col items-center justify-center gap-1 text-label-sm ${
                pathname.includes('/execute') ? 'text-secondary font-semibold' : 'text-on-surface-muted'
              }`}
            >
              <MessageSquarePlus className="w-5 h-5" aria-hidden="true" />
              <span>Execute WO</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className={`flex flex-col items-center justify-center gap-1 text-label-sm ${
                pathname === '/notifications' ? 'text-secondary font-semibold' : 'text-on-surface-muted'
              }`}
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              <span>Alerts ({unreadCount})</span>
            </button>
          </nav>
        ) : null}
      </div>

      {/* Global Command / Quick Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global Quick Search"
        subtitle="Jump directly to work orders, service requests, customers, assets, or technicians."
      >
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              autoFocus
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type ID (e.g. WO-2026-0418), customer, serial number..."
              className="w-full pl-9 pr-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </div>

          <div className="flex flex-col divide-y divide-outline border border-outline rounded-sm overflow-hidden max-h-72 overflow-y-auto">
            {searchQuery.trim() === '' ? (
              <div className="p-4 text-body-sm text-on-surface-muted">
                Start typing to search across your authorized {roleLabel} workspace scope.
              </div>
            ) : searchResults.length === 0 ? (
              <div className="p-4 text-body-sm text-on-surface-muted">
                No matching records found for “{searchQuery}”.
              </div>
            ) : (
              searchResults.map((res) => (
                <button
                  key={`${res.type}-${res.id}`}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                    navigate(res.to);
                  }}
                  className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-surface-subtle transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-label-md text-on-surface truncate">{res.title}</p>
                    <p className="text-body-sm text-on-surface-muted truncate">{res.subtitle}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-xs bg-surface-subtle border border-outline text-label-sm text-on-surface shrink-0">
                    {res.type}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
