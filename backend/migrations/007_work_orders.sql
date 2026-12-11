CREATE TABLE IF NOT EXISTS work_orders (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    source_request_id UUID NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL CHECK (type IN ('Corrective', 'Preventive', 'Installation', 'Inspection', 'Emergency', 'General', 'Warranty')),
    category TEXT NOT NULL,
    customer_id UUID NOT NULL,
    location_id UUID NOT NULL,
    asset_id UUID NULL,
    assigned_tech_id TEXT NOT NULL DEFAULT '',
    assigned_team_id TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
    status TEXT NOT NULL CHECK (status IN ('Draft', 'Open', 'Scheduled', 'Assigned', 'Accepted', 'In Progress', 'On Hold', 'Completed', 'Under Review', 'Approved', 'Closed', 'Cancelled')),
    scheduled_date TEXT NOT NULL,
    scheduled_start TEXT NOT NULL,
    scheduled_end TEXT NOT NULL,
    estimated_duration_hours DOUBLE PRECISION NOT NULL CHECK (estimated_duration_hours > 0),
    sla_target_label TEXT NOT NULL DEFAULT '',
    sla_risk TEXT NOT NULL DEFAULT 'On Track' CHECK (sla_risk IN ('On Track', 'At Risk', 'Breached')),
    estimated_cost_etb BIGINT NOT NULL DEFAULT 0 CHECK (estimated_cost_etb >= 0),
    work_logs JSONB NOT NULL DEFAULT '[]'::jsonb,
    checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
    parts_used JSONB NOT NULL DEFAULT '[]'::jsonb,
    timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
    rejection_reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ NULL,
    UNIQUE (company_id, id),
    FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, customer_id, location_id) REFERENCES locations(company_id, customer_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, asset_id) REFERENCES assets(company_id, id),
    FOREIGN KEY (company_id, source_request_id) REFERENCES service_requests(company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_work_orders_source_request
    ON work_orders(company_id, source_request_id)
    WHERE source_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_work_orders_company_created
    ON work_orders(company_id, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_work_orders_customer_schedule
    ON work_orders(company_id, customer_id, scheduled_date)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_work_orders_company_status_schedule
    ON work_orders(company_id, status, scheduled_date)
    WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS work_order_assignments (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL,
    work_order_id UUID NOT NULL,
    technician_id TEXT NOT NULL,
    assigned_by TEXT NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, work_order_id, technician_id),
    FOREIGN KEY (company_id, work_order_id) REFERENCES work_orders(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_work_order_assignments_technician
    ON work_order_assignments(company_id, technician_id, assigned_at DESC);

CREATE TABLE IF NOT EXISTS work_order_attachments (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL,
    work_order_id UUID NOT NULL,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
    uploaded_by TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    content BYTEA NOT NULL,
    FOREIGN KEY (company_id, work_order_id) REFERENCES work_orders(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_work_order_attachments_lookup
    ON work_order_attachments(company_id, work_order_id, uploaded_at DESC);

INSERT INTO work_orders (
    id, company_id, source_request_id, title, description, type, category, customer_id, location_id,
    asset_id, assigned_team_id, priority, status, scheduled_date, scheduled_start, scheduled_end,
    estimated_duration_hours, sla_target_label, sla_risk, estimated_cost_etb,
    work_logs, checklist, parts_used, timeline, created_at, updated_at
)
SELECT
    conversion.id, conversion.company_id, request.id, request.title, request.description,
    conversion.work_order_type, request.category, request.customer_id, request.location_id,
    request.asset_id, request.assigned_team_id, request.priority, 'Open',
    conversion.scheduled_date, conversion.scheduled_start,
    to_char((conversion.scheduled_start::time + interval '2 hours'), 'HH24:MI'),
    2, CASE WHEN request.priority = 'Critical' THEN '15m Response' ELSE '4h Response' END,
    'On Track', 0, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, request.timeline,
    request.created_at, request.updated_at
FROM service_request_work_orders conversion
JOIN service_requests request
    ON request.company_id = conversion.company_id AND request.id = conversion.service_request_id
WHERE NOT EXISTS (
    SELECT 1 FROM work_orders existing
    WHERE existing.company_id = conversion.company_id AND existing.id = conversion.id
);

ALTER TABLE service_request_work_orders
    ADD CONSTRAINT service_request_work_orders_company_id_key UNIQUE (company_id, id);

ALTER TABLE service_request_work_orders
    ADD CONSTRAINT service_request_work_orders_work_order_fk
    FOREIGN KEY (company_id, id) REFERENCES work_orders(company_id, id) ON DELETE CASCADE;
