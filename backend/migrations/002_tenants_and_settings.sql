ALTER TABLE companies
    ADD COLUMN IF NOT EXISTS domain TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS industry TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'Starter',
    ADD COLUMN IF NOT EXISTS monthly_fee_etb BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS seats_total INT NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS billing_status TEXT NOT NULL DEFAULT 'trial',
    ADD COLUMN IF NOT EXISTS renewal_date TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS owner_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS owner_email TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS owner_phone TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS branches TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_companies_status ON companies(status);

CREATE TABLE IF NOT EXISTS company_settings (
    company_id UUID PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    tax_id TEXT NOT NULL DEFAULT '',
    primary_city TEXT NOT NULL DEFAULT '',
    default_currency TEXT NOT NULL DEFAULT 'ETB',
    timezone TEXT NOT NULL DEFAULT 'Africa/Addis_Ababa',
    working_hours_start TEXT NOT NULL DEFAULT '08:00',
    working_hours_end TEXT NOT NULL DEFAULT '17:30',
    auto_assign_by_skill BOOLEAN NOT NULL DEFAULT TRUE,
    require_customer_sign_off BOOLEAN NOT NULL DEFAULT TRUE,
    notify_on_sla_warning_minutes INT NOT NULL DEFAULT 30,
    two_factor_required BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO company_settings (company_id, primary_city, updated_at)
SELECT id, city, NOW() FROM companies
ON CONFLICT (company_id) DO NOTHING;
