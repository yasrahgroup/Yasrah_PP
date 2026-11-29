-- Glass 3D Studio Module - Add-on Module for Glass ERP
-- This migration creates all necessary tables for the Glass 3D Studio functionality
-- All tables include company_id for tenant isolation

-- Glass 3D Categories (product categories for 3D models)
CREATE TABLE IF NOT EXISTS glass_3d_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT,
    icon VARCHAR(100),
    sort_order INTEGER DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID,
    CONSTRAINT uq_glass_3d_category_company_code UNIQUE (company_id, code)
);
CREATE INDEX ix_glass_3d_categories_company_id ON glass_3d_categories(company_id);
CREATE INDEX ix_glass_3d_categories_active ON glass_3d_categories(active) WHERE active = true;

-- Glass 3D Models (3D asset library)
CREATE TABLE IF NOT EXISTS glass_3d_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    category_id UUID REFERENCES glass_3d_categories(id) ON DELETE SET NULL,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT,
    model_file_path VARCHAR(500),
    model_file_size BIGINT,
    model_format VARCHAR(20) DEFAULT 'glb',
    thumbnail_path VARCHAR(500),
    preview_image_path VARCHAR(500),
    version INTEGER DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')),
    is_template BOOLEAN DEFAULT false,
    metadata JSONB DEFAULT '{}'::jsonb,
    tags TEXT[],
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID,
    published_at TIMESTAMPTZ,
    CONSTRAINT uq_glass_3d_model_company_code UNIQUE (company_id, code)
);
CREATE INDEX ix_glass_3d_models_company_id ON glass_3d_models(company_id);
CREATE INDEX ix_glass_3d_models_category_id ON glass_3d_models(category_id);
CREATE INDEX ix_glass_3d_models_product_id ON glass_3d_models(product_id);
CREATE INDEX ix_glass_3d_models_status ON glass_3d_models(status);
CREATE INDEX ix_glass_3d_models_active ON glass_3d_models(active) WHERE active = true;

-- Glass 3D Materials (material definitions for glass types)
CREATE TABLE IF NOT EXISTS glass_3d_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    material_type VARCHAR(50) NOT NULL,
    transparency DECIMAL(5,4) DEFAULT 0.9,
    reflectivity DECIMAL(5,4) DEFAULT 0.1,
    roughness DECIMAL(5,4) DEFAULT 0.1,
    metalness DECIMAL(5,4) DEFAULT 0.0,
    ior DECIMAL(5,4) DEFAULT 1.5,
    color_hex VARCHAR(7) DEFAULT '#FFFFFF',
    texture_path VARCHAR(500),
    properties JSONB DEFAULT '{}'::jsonb,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT uq_glass_3d_material_company_code UNIQUE (company_id, code)
);
CREATE INDEX ix_glass_3d_materials_company_id ON glass_3d_materials(company_id);
CREATE INDEX ix_glass_3d_materials_active ON glass_3d_materials(active) WHERE active = true;

-- Glass 3D Configurations (saved custom glass designs)
CREATE TABLE IF NOT EXISTS glass_3d_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    model_id UUID REFERENCES glass_3d_models(id) ON DELETE SET NULL,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    quotation_id UUID,
    sales_order_id UUID,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT,
    glass_type VARCHAR(50),
    width_mm DECIMAL(10,2),
    height_mm DECIMAL(10,2),
    thickness_mm DECIMAL(10,2),
    num_layers INTEGER DEFAULT 1,
    color_hex VARCHAR(7),
    transparency DECIMAL(5,4),
    shape VARCHAR(20) DEFAULT 'RECTANGULAR',
    corner_radius_mm DECIMAL(10,2),
    edge_type VARCHAR(50),
    surface_treatment VARCHAR(50),
    interlayer_type VARCHAR(50),
    spacer_thickness_mm DECIMAL(10,2),
    custom_properties JSONB DEFAULT '{}'::jsonb,
    is_template BOOLEAN DEFAULT false,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','ARCHIVED')),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID,
    approved_by UUID,
    approved_at TIMESTAMPTZ,
    CONSTRAINT uq_glass_3d_config_company_code UNIQUE (company_id, code)
);
CREATE INDEX ix_glass_3d_configurations_company_id ON glass_3d_configurations(company_id);
CREATE INDEX ix_glass_3d_configurations_model_id ON glass_3d_configurations(model_id);
CREATE INDEX ix_glass_3d_configurations_product_id ON glass_3d_configurations(product_id);
CREATE INDEX ix_glass_3d_configurations_quotation_id ON glass_3d_configurations(quotation_id);
CREATE INDEX ix_glass_3d_configurations_sales_order_id ON glass_3d_configurations(sales_order_id);
CREATE INDEX ix_glass_3d_configurations_customer_id ON glass_3d_configurations(customer_id);
CREATE INDEX ix_glass_3d_configurations_status ON glass_3d_configurations(status);

-- Glass 3D Layers (layer definitions for multi-layer glass structures)
CREATE TABLE IF NOT EXISTS glass_3d_layers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    configuration_id UUID NOT NULL REFERENCES glass_3d_configurations(id) ON DELETE CASCADE,
    layer_sequence INTEGER NOT NULL,
    layer_type VARCHAR(50) NOT NULL,
    material_id UUID REFERENCES glass_3d_materials(id) ON DELETE SET NULL,
    thickness_mm DECIMAL(10,2),
    glass_type VARCHAR(50),
    color_hex VARCHAR(7),
    transparency DECIMAL(5,4),
    properties JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX ix_glass_3d_layers_configuration_id ON glass_3d_layers(configuration_id);

-- Glass 3D Templates (reusable design templates)
CREATE TABLE IF NOT EXISTS glass_3d_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    configuration_id UUID NOT NULL REFERENCES glass_3d_configurations(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT,
    category VARCHAR(50),
    thumbnail_path VARCHAR(500),
    is_system BOOLEAN DEFAULT false,
    usage_count INTEGER DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID,
    CONSTRAINT uq_glass_3d_template_company_code UNIQUE (company_id, code)
);
CREATE INDEX ix_glass_3d_templates_company_id ON glass_3d_templates(company_id);
CREATE INDEX ix_glass_3d_templates_configuration_id ON glass_3d_templates(configuration_id);
CREATE INDEX ix_glass_3d_templates_active ON glass_3d_templates(active) WHERE active = true;

-- Glass 3D Assets (file storage tracking for 3D assets)
CREATE TABLE IF NOT EXISTS glass_3d_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    asset_type VARCHAR(50) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT,
    file_format VARCHAR(20),
    mime_type VARCHAR(100),
    storage_provider VARCHAR(50) DEFAULT 'local',
    checksum VARCHAR(64),
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    created_by UUID
);
CREATE INDEX ix_glass_3d_assets_company_id ON glass_3d_assets(company_id);
CREATE INDEX ix_glass_3d_assets_asset_type ON glass_3d_assets(asset_type);

-- Glass 3D Approvals (design approval workflow)
CREATE TABLE IF NOT EXISTS glass_3d_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    configuration_id UUID NOT NULL REFERENCES glass_3d_configurations(id) ON DELETE CASCADE,
    approval_status VARCHAR(20) NOT NULL CHECK (approval_status IN ('PENDING','APPROVED','REJECTED')),
    approver_id UUID,
    comments TEXT,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX ix_glass_3d_approvals_company_id ON glass_3d_approvals(company_id);
CREATE INDEX ix_glass_3d_approvals_configuration_id ON glass_3d_approvals(configuration_id);

-- Glass 3D Exports (export history tracking)
CREATE TABLE IF NOT EXISTS glass_3d_exports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    configuration_id UUID REFERENCES glass_3d_configurations(id) ON DELETE SET NULL,
    model_id UUID REFERENCES glass_3d_models(id) ON DELETE SET NULL,
    export_type VARCHAR(50) NOT NULL,
    file_path VARCHAR(500),
    file_size BIGINT,
    export_format VARCHAR(20),
    exported_by UUID,
    created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX ix_glass_3d_exports_company_id ON glass_3d_exports(company_id);
CREATE INDEX ix_glass_3d_exports_configuration_id ON glass_3d_exports(configuration_id);

-- Glass 3D Versions (model version history)
CREATE TABLE IF NOT EXISTS glass_3d_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    model_id UUID NOT NULL REFERENCES glass_3d_models(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    file_path VARCHAR(500),
    file_size BIGINT,
    change_description TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT uq_glass_3d_version_model_version UNIQUE (model_id, version_number)
);
CREATE INDEX ix_glass_3d_versions_company_id ON glass_3d_versions(company_id);
CREATE INDEX ix_glass_3d_versions_model_id ON glass_3d_versions(model_id);

-- Add audit trigger function if not exists
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create audit triggers for all tables with updated_at
CREATE TRIGGER update_glass_3d_categories_updated_at BEFORE UPDATE ON glass_3d_categories
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_glass_3d_models_updated_at BEFORE UPDATE ON glass_3d_models
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_glass_3d_materials_updated_at BEFORE UPDATE ON glass_3d_materials
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_glass_3d_configurations_updated_at BEFORE UPDATE ON glass_3d_configurations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_glass_3d_templates_updated_at BEFORE UPDATE ON glass_3d_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS) policies for tenant isolation
ALTER TABLE glass_3d_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE glass_3d_versions ENABLE ROW LEVEL SECURITY;

-- RLS Policies (same pattern as V9/V11: session GUC app.current_tenant_id, NULL = unrestricted)
DROP POLICY IF EXISTS glass_3d_categories_isolation ON glass_3d_categories;
CREATE POLICY glass_3d_categories_isolation ON glass_3d_categories
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_models_isolation ON glass_3d_models;
CREATE POLICY glass_3d_models_isolation ON glass_3d_models
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_materials_isolation ON glass_3d_materials;
CREATE POLICY glass_3d_materials_isolation ON glass_3d_materials
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_configurations_isolation ON glass_3d_configurations;
CREATE POLICY glass_3d_configurations_isolation ON glass_3d_configurations
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_layers_isolation ON glass_3d_layers;
CREATE POLICY glass_3d_layers_isolation ON glass_3d_layers
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR EXISTS (
            SELECT 1 FROM glass_3d_configurations c
            WHERE c.id = glass_3d_layers.configuration_id
            AND c.company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
        )
    );

DROP POLICY IF EXISTS glass_3d_templates_isolation ON glass_3d_templates;
CREATE POLICY glass_3d_templates_isolation ON glass_3d_templates
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_assets_isolation ON glass_3d_assets;
CREATE POLICY glass_3d_assets_isolation ON glass_3d_assets
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_approvals_isolation ON glass_3d_approvals;
CREATE POLICY glass_3d_approvals_isolation ON glass_3d_approvals
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_exports_isolation ON glass_3d_exports;
CREATE POLICY glass_3d_exports_isolation ON glass_3d_exports
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );

DROP POLICY IF EXISTS glass_3d_versions_isolation ON glass_3d_versions;
CREATE POLICY glass_3d_versions_isolation ON glass_3d_versions
    FOR ALL USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR company_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );
