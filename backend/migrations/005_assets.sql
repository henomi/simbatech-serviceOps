ALTER TABLE locations
    ADD CONSTRAINT locations_company_customer_id_key UNIQUE (company_id, customer_id, id);

CREATE TABLE IF NOT EXISTS assets (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL,
    location_id UUID NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    model TEXT NOT NULL,
    serial_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Under Maintenance', 'Decommissioned')),
    warranty_status TEXT NOT NULL DEFAULT 'Under Warranty'
        CHECK (warranty_status IN ('Under Warranty', 'Expiring Soon', 'Expired')),
    installation_date TEXT NOT NULL DEFAULT '',
    commissioning_date TEXT NOT NULL DEFAULT '',
    warranty_expiration TEXT NOT NULL DEFAULT '',
    documents JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ NULL,
    FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
    FOREIGN KEY (company_id, customer_id, location_id)
        REFERENCES locations(company_id, customer_id, id) ON DELETE CASCADE,
    UNIQUE (company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_assets_company_serial_number_active
    ON assets(company_id, LOWER(serial_number))
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_company_created
    ON assets(company_id, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_customer_location
    ON assets(company_id, customer_id, location_id)
    WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS asset_related_records (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL,
    asset_id UUID NOT NULL,
    resource_type TEXT NOT NULL CHECK (resource_type IN ('maintenance-history', 'work-orders', 'service-requests')),
    data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (company_id, asset_id) REFERENCES assets(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_asset_related_records_lookup
    ON asset_related_records(company_id, asset_id, resource_type, created_at DESC);
