CREATE TABLE IF NOT EXISTS locations (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL,
    name TEXT NOT NULL,
    tag TEXT NOT NULL CHECK (tag IN ('Primary', 'Branch', 'Regional', 'Site')),
    address TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    gps TEXT NOT NULL DEFAULT '',
    contact_person TEXT NOT NULL DEFAULT '',
    contact_phone TEXT NOT NULL DEFAULT '',
    access_instructions TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ NULL,
    FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
    UNIQUE (company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_locations_company_created
    ON locations(company_id, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_locations_customer
    ON locations(company_id, customer_id)
    WHERE archived_at IS NULL;
