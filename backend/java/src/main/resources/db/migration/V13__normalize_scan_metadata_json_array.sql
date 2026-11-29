-- Normalize legacy scan_events.scan_metadata JSON objects (e.g. '{}') to JSON arrays
-- so Hibernate's List<Object> JSON mapping can deserialize all rows cleanly.

UPDATE scan_events
SET scan_metadata = CASE
    WHEN scan_metadata = '{}'::jsonb THEN '[]'::jsonb
    ELSE jsonb_build_array(scan_metadata)
END
WHERE jsonb_typeof(scan_metadata) = 'object';
