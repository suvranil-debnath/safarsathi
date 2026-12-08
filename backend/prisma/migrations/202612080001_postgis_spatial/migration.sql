-- PostGIS Spatial Extension & GIST Indexing Migration for SafarSathi
-- Run automatically on PostgreSQL hosts with PostGIS installed (e.g. RDS / Supabase / Self-Hosted PostGIS).

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE "Route"
  ADD COLUMN IF NOT EXISTS start_geofence geometry(Point, 4326),
  ADD COLUMN IF NOT EXISTS end_geofence geometry(Point, 4326),
  ADD COLUMN IF NOT EXISTS route_line geometry(LineString, 4326);

ALTER TABLE "Stop"
  ADD COLUMN IF NOT EXISTS location_geom geometry(Point, 4326);

ALTER TABLE "TelemetryPoint"
  ADD COLUMN IF NOT EXISTS location_geom geometry(Point, 4326);

CREATE INDEX IF NOT EXISTS route_start_geofence_gix ON "Route" USING GIST (start_geofence);
CREATE INDEX IF NOT EXISTS route_end_geofence_gix ON "Route" USING GIST (end_geofence);
CREATE INDEX IF NOT EXISTS route_line_gix ON "Route" USING GIST (route_line);
CREATE INDEX IF NOT EXISTS stop_location_geom_gix ON "Stop" USING GIST (location_geom);
CREATE INDEX IF NOT EXISTS telemetry_location_geom_gix ON "TelemetryPoint" USING GIST (location_geom);

-- Example PostGIS queries used by src/shared/spatial.ts when PostGIS is active:
-- 1. Geofence containment (ST_DWithin on geography for accurate meter radius):
--    SELECT ST_DWithin(
--      ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
--      start_geofence::geography,
--      geofence_radius_m
--    ) FROM "Route" WHERE id = $3;
-- 2. Snapping coordinates along route polyline (ST_LineLocatePoint):
--    SELECT ST_LineLocatePoint(route_line, ST_SetSRID(ST_MakePoint($1, $2), 4326)) * 100.0;
-- 3. Distance check (ST_Distance):
--    SELECT ST_Distance(
--      ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
--      ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
--    );
