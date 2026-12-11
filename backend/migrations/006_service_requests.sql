CREATE TABLE IF NOT EXISTS service_requests (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL,
    location_id UUID NOT NULL,
    asset_id UUID NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
    status TEXT NOT NULL CHECK (status IN ('New', 'Under Review', 'Accepted', 'Rejected', 'Needs Info', 'Converted to WO', 'Closed')),
    source TEXT NOT NULL,
    preferred_date TEXT NOT NULL DEFAULT '',
    submitted_by TEXT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL,
    assigned_team_id TEXT NOT NULL DEFAULT '',
    linked_work_order_id UUID NULL,
    rejection_reason TEXT NOT NULL DEFAULT '',
    timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ NULL,
    UNIQUE (company_id, id),
    FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, customer_id, location_id) REFERENCES locations(company_id, customer_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, asset_id) REFERENCES assets(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_service_requests_company_created
    ON service_requests(company_id, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_customer_created
    ON service_requests(company_id, customer_id, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_company_status
    ON service_requests(company_id, status, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_asset_created
    ON service_requests(company_id, asset_id, created_at DESC)
    WHERE archived_at IS NULL AND asset_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_requests_linked_work_order
    ON service_requests(company_id, linked_work_order_id)
    WHERE linked_work_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS service_request_work_orders (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL,
    service_request_id UUID NOT NULL UNIQUE,
    work_order_type TEXT NOT NULL,
    scheduled_date TEXT NOT NULL,
    scheduled_start TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (company_id, service_request_id) REFERENCES service_requests(company_id, id) ON DELETE CASCADE
);
