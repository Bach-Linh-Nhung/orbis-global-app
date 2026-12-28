-- ORBIS Global Multi-Vertical Super-App — Production PostgreSQL 16 + PostGIS Schema
-- Designed for multi-region deployment, geospatial indexing, and horizontal scaling.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE countries (
  code CHAR(2) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  native_name VARCHAR(120) NOT NULL,
  currency_code CHAR(3) NOT NULL,
  currency_symbol VARCHAR(8) NOT NULL,
  exchange_rate_to_usd NUMERIC(14, 6) NOT NULL DEFAULT 1.0,
  default_lang VARCHAR(10) NOT NULL DEFAULT 'en',
  distance_unit VARCHAR(4) NOT NULL DEFAULT 'km',
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  payment_methods JSONB NOT NULL DEFAULT '[]'::jsonb,
  compliance_regime VARCHAR(64) NOT NULL DEFAULT 'GDPR',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE cities (
  id VARCHAR(64) PRIMARY KEY,
  country_code CHAR(2) NOT NULL REFERENCES countries(code),
  name VARCHAR(120) NOT NULL,
  native_name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) UNIQUE NOT NULL,
  location GEOGRAPHY(Point, 4326) NOT NULL,
  hero_image TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE categories (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(80) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  icon VARCHAR(64) NOT NULL,
  color VARCHAR(16) NOT NULL DEFAULT '#E11D48',
  parent_id VARCHAR(64) REFERENCES categories(id),
  booking_flow VARCHAR(48) NOT NULL DEFAULT 'time_slot_appointment',
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  schema_config JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE businesses (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(160) UNIQUE NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL REFERENCES categories(id),
  city_id VARCHAR(64) NOT NULL REFERENCES cities(id),
  name VARCHAR(200) NOT NULL,
  local_name VARCHAR(200) NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  description_lang VARCHAR(10) NOT NULL DEFAULT 'en',
  address TEXT NOT NULL,
  district VARCHAR(120) NOT NULL DEFAULT '',
  location GEOGRAPHY(Point, 4326) NOT NULL,
  price_tier SMALLINT NOT NULL DEFAULT 2,
  avg_spend_usd NUMERIC(10, 2) NOT NULL DEFAULT 30,
  cover_image TEXT NOT NULL,
  gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  vertical_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  ranking_badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
  review_count INT NOT NULL DEFAULT 0,
  trust_index NUMERIC(5, 2) NOT NULL DEFAULT 95.0,
  verification_status VARCHAR(24) NOT NULL DEFAULT 'verified',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_businesses_geo ON businesses USING GIST (location);
CREATE INDEX idx_businesses_city_cat ON businesses (city_id, category_id);
CREATE INDEX idx_businesses_name_trgm ON businesses USING GIN (name gin_trgm_ops);
CREATE INDEX idx_businesses_attrs_gin ON businesses USING GIN (vertical_attributes);
