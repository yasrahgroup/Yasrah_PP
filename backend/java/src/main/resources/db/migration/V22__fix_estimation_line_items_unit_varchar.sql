-- Align estimation_line_items.unit column type with JPA entity (VARCHAR)
ALTER TABLE estimation_line_items ALTER COLUMN unit TYPE VARCHAR(255) USING unit::text;
