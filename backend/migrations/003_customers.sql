CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('Business', 'Individual')),
    industry TEXT NOT NULL DEFAULT '',
    primary_contact TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    head_office_address TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    contract_tier TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ NULL,
    UNIQUE (company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_customers_company_created
    ON customers(company_id, created_at DESC)
    WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_customers_company_name
    ON customers(company_id, LOWER(name))
    WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS customer_related_records (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL,
    customer_id UUID NOT NULL,
    resource_type TEXT NOT NULL CHECK (resource_type IN ('locations', 'assets', 'service-requests', 'work-orders')),
    data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_customer_related_records_lookup
    ON customer_related_records(company_id, customer_id, resource_type, created_at DESC);
