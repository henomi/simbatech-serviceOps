import React, {useEffect} from 'react';
import {ChevronLeft, ChevronRight, X} from 'lucide-react';
import {ActivityEvent, PriorityLevel} from '../../types/domain';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'accent';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-sm font-label transition-colors duration-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-label-md',
    md: 'px-4 py-2 text-label-lg',
  };
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-secondary text-on-secondary hover:opacity-95',
    secondary: 'bg-surface-card text-on-surface border border-outline-strong hover:bg-surface-subtle',
    danger: 'bg-danger text-on-danger hover:opacity-95',
    accent: 'bg-accent text-on-accent hover:opacity-95',
    ghost: 'bg-transparent text-on-surface hover:bg-surface-subtle',
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({children, className = ''}) => (
  <section className={`bg-surface-card border border-outline rounded-md shadow-xs ${className}`}>
    {children}
  </section>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: 'neutral' | 'secondary' | 'success' | 'warning' | 'danger';
  onClick?: () => void;
}> = ({label, value, sublabel, icon, tone = 'neutral', onClick}) => {
  const toneClasses: Record<string, string> = {
    neutral: 'bg-surface-subtle text-on-surface',
    secondary: 'bg-secondary-container text-on-secondary-container',
    success: 'bg-success-container text-on-success-container',
    warning: 'bg-warning-container text-on-warning-container',
    danger: 'bg-danger-container text-on-danger-container',
  };

  const inner = (
    <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
      <div className="min-w-0 flex flex-col gap-1">
        <span className="text-label-md text-on-surface-muted truncate">{label}</span>
        <span className="font-headline text-headline-lg text-on-surface tabular-nums leading-tight">
          {value}
        </span>
        {sublabel ? <span className="text-body-sm text-on-surface-muted truncate">{sublabel}</span> : null}
      </div>
      {icon ? (
        <div className={`w-9 h-9 rounded-sm flex items-center justify-center shrink-0 ${toneClasses[tone]}`}>
          {icon}
        </div>
      ) : null}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left bg-surface-card border border-outline rounded-md shadow-xs hover:border-outline-strong transition-colors"
      >
        {inner}
      </button>
    );
  }

  return <Card>{inner}</Card>;
};

const STATUS_STYLE_MAP: Record<string, string> = {
  // Positive
  Active: 'bg-success-container text-on-success-container',
  Approved: 'bg-success-container text-on-success-container',
  Closed: 'bg-success-container text-on-success-container',
  Passed: 'bg-success-container text-on-success-container',
  Paid: 'bg-success-container text-on-success-container',
  Met: 'bg-success-container text-on-success-container',
  Operational: 'bg-success-container text-on-success-container',
  Available: 'bg-success-container text-on-success-container',
  'Under Warranty': 'bg-accent-container text-on-accent-container',
  'On Track': 'bg-success-container text-on-success-container',
  Accepted: 'bg-accent-container text-on-accent-container',
  'Converted to WO': 'bg-accent-container text-on-accent-container',

  // Active / In Progress / Info
  'In Progress': 'bg-accent-container text-on-accent-container',
  'On Job': 'bg-secondary-container text-on-secondary-container',
  Assigned: 'bg-secondary-container text-on-secondary-container',
  Scheduled: 'bg-primary-tint text-on-primary-tint',
  New: 'bg-secondary-container text-on-secondary-container',
  Open: 'bg-primary-tint text-on-primary-tint',
  Completed: 'bg-primary-tint text-on-primary-tint',
  Trial: 'bg-primary-tint text-on-primary-tint',

  // Attention / Warning
  'Under Review': 'bg-warning-container text-on-warning-container',
  'Pending Review': 'bg-warning-container text-on-warning-container',
  Pending: 'bg-warning-container text-on-warning-container',
  Invited: 'bg-warning-container text-on-warning-container',
  'Needs Info': 'bg-warning-container text-on-warning-container',
  'Corrections Requested': 'bg-warning-container text-on-warning-container',
  'On Hold': 'bg-warning-container text-on-warning-container',
  'At Risk': 'bg-warning-container text-on-warning-container',
  'Under Maintenance': 'bg-warning-container text-on-warning-container',
  'Expiring Soon': 'bg-warning-container text-on-warning-container',
  Degraded: 'bg-warning-container text-on-warning-container',

  // Negative / Danger
  Suspended: 'bg-danger-container text-on-danger-container',
  Rejected: 'bg-danger-container text-on-danger-container',
  Cancelled: 'bg-danger-container text-on-danger-container',
  Breached: 'bg-danger-container text-on-danger-container',
  'Past Due': 'bg-danger-container text-on-danger-container',
  Expired: 'bg-danger-container text-on-danger-container',

  // Neutral
  Draft: 'bg-surface-subtle text-on-surface-muted',
  Paused: 'bg-surface-subtle text-on-surface-muted',
  Deactivated: 'bg-surface-subtle text-on-surface-muted',
  Decommissioned: 'bg-surface-subtle text-on-surface-muted',
  'Off Duty': 'bg-surface-subtle text-on-surface-muted',
  'On Leave': 'bg-surface-subtle text-on-surface-muted',
  Inactive: 'bg-surface-subtle text-on-surface-muted',
};

export const StatusBadge: React.FC<{status: string; pill?: boolean}> = ({status, pill = false}) => {
  const classes = STATUS_STYLE_MAP[status] ?? 'bg-surface-subtle text-on-surface';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 ${
        pill ? 'rounded-full' : 'rounded-xs'
      } text-label-sm font-label whitespace-nowrap shrink-0 ${classes}`}
    >
      {status}
    </span>
  );
};

export const PriorityBadge: React.FC<{priority: PriorityLevel}> = ({priority}) => {
  const map: Record<PriorityLevel, string> = {
    Critical: 'bg-danger-container text-on-danger-container',
    High: 'bg-warning-container text-on-warning-container',
    Medium: 'bg-surface-subtle text-on-surface',
    Low: 'bg-surface-subtle text-on-surface-muted',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-xs text-label-sm font-label whitespace-nowrap shrink-0 ${map[priority]}`}
    >
      {priority}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({open, onClose, title, subtitle, maxWidth = 'max-w-lg', children, footer}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-surface-card border border-outline rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <header className="flex items-start justify-between gap-4 px-5 py-4 border-b border-outline shrink-0">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">{title}</h2>
            {subtitle ? <p className="text-body-sm text-on-surface-muted mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-sm text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
        {footer ? (
          <footer className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-surface-subtle border-t border-outline shrink-0">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
};

export const Tabs: React.FC<{
  tabs: {id: string; label: string; count?: number}[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}> = ({tabs, activeId, onChange, className = ''}) => (
  <div className={`border-b border-outline flex flex-wrap items-center gap-5 ${className}`} role="tablist">
    {tabs.map((tab) => {
      const active = tab.id === activeId;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tab.id)}
          className={`pb-3 border-b-2 text-label-md font-label transition-colors whitespace-nowrap shrink-0 ${
            active
              ? 'border-secondary text-on-surface'
              : 'border-transparent text-on-surface-muted hover:text-on-surface'
          }`}
        >
          {tab.label}
          {typeof tab.count === 'number' ? ` (${tab.count})` : ''}
        </button>
      );
    })}
  </div>
);

export const ActivityTimeline: React.FC<{events: ActivityEvent[]}> = ({events}) => {
  const dotColor: Record<string, string> = {
    info: 'bg-secondary',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  };

  if (events.length === 0) {
    return <p className="text-body-sm text-on-surface-muted">No recorded events yet.</p>;
  }

  return (
    <ol className="relative flex flex-col gap-4 pl-5 border-l border-outline ml-2">
      {events.map((ev) => (
        <li key={ev.id} className="relative">
          <span
            className={`absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-surface-card ${
              dotColor[ev.tone ?? 'info']
            }`}
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-label-md text-on-surface">{ev.action}</p>
            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{ev.timestamp}</span>
          </div>
          <p className="text-body-sm text-on-surface-muted">
            {ev.actorName} · {ev.actorRole}
          </p>
          {ev.note ? (
            <p className="mt-1 p-2 rounded-sm bg-surface-subtle border border-outline text-body-sm text-on-surface">
              {ev.note}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
};

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({icon, title, description, action}) => (
  <div className="p-8 text-center flex flex-col items-center justify-center gap-2">
    {icon ? (
      <div className="w-10 h-10 rounded-sm bg-surface-subtle text-on-surface-muted flex items-center justify-center">
        {icon}
      </div>
    ) : null}
    <h3 className="font-title text-title-md text-on-surface">{title}</h3>
    <p className="text-body-sm text-on-surface-muted max-w-md">{description}</p>
    {action ? <div className="mt-2">{action}</div> : null}
  </div>
);

export const Pagination: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (next: number) => void;
}> = ({page, pageSize, total, onPageChange}) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="px-4 py-3 border-t border-outline flex flex-wrap items-center justify-between gap-3">
      <span className="text-body-sm text-on-surface-muted tabular-nums">
        Showing {start}–{end} of {total} records
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-outline-strong bg-surface-card text-label-md text-on-surface hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Prev
        </button>
        <span className="px-2.5 py-1 text-label-md text-on-surface tabular-nums">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-outline-strong bg-surface-card text-label-md text-on-surface hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
