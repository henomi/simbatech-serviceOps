CREATE TABLE IF NOT EXISTS schedules (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL,
    technician_id TEXT NOT NULL DEFAULT '',
    team_id TEXT NOT NULL DEFAULT '',
    scheduled_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Scheduled', 'Rescheduled', 'Cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMPTZ NULL,
    UNIQUE (company_id, id),
    FOREIGN KEY (company_id, work_order_id) REFERENCES work_orders(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_schedules_company_date
    ON schedules(company_id, scheduled_date, start_time)
    WHERE cancelled_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_schedules_technician_date
    ON schedules(company_id, technician_id, scheduled_date)
    WHERE cancelled_at IS NULL;
