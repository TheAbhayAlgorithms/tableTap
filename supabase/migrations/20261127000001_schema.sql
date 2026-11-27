-- TableTap Core Schema (Section 7)
-- All monetary values stored as integer minor units (paise/cents).
-- Zero personal data in customer-facing tables.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enums
CREATE TYPE public.staff_role AS ENUM ('owner', 'manager', 'kitchen', 'waiter');
CREATE TYPE public.table_zone AS ENUM ('Indoor', 'Patio', 'Counter');
CREATE TYPE public.diet_type AS ENUM ('veg', 'non_veg', 'egg');
CREATE TYPE public.station_type AS ENUM ('Bar', 'Kitchen', 'Bakery');
CREATE TYPE public.order_status AS ENUM (
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'SERVED',
  'REJECTED',
  'CANCELLED_BY_CUSTOMER'
);
CREATE TYPE public.order_item_status AS ENUM ('ACTIVE', 'UNAVAILABLE');
CREATE TYPE public.actor_type AS ENUM ('customer', 'staff', 'system');

-- 1. Cafes
CREATE TABLE public.cafes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo_url text,
  theme jsonb NOT NULL DEFAULT '{"accent":"#9a3412"}'::jsonb,
  currency text NOT NULL DEFAULT 'INR',
  tax_pct numeric(5,2) NOT NULL DEFAULT 5.00 CHECK (tax_pct >= 0 AND tax_pct <= 50),
  service_pct numeric(5,2) NOT NULL DEFAULT 0.00 CHECK (service_pct >= 0 AND service_pct <= 30),
  settings jsonb NOT NULL DEFAULT '{
    "occupancy_gate": "confirm",
    "default_eta_minutes": 15,
    "response_timeout_minutes": 3,
    "retention_days": 90,
    "languages": ["en", "hi"],
    "auto_reject_outside_hours": false,
    "payment_gateway_enabled": false
  }'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Staff Profiles (linked to auth.users, never readable by customers)
CREATE TABLE public.staff_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  role public.staff_role NOT NULL,
  display_name text NOT NULL,
  pin_hash text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_staff_profiles_cafe ON public.staff_profiles(cafe_id, active);

-- 3. Tables
CREATE TABLE public.tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  label text NOT NULL,
  slug text NOT NULL,
  zone public.table_zone NOT NULL DEFAULT 'Indoor',
  capacity integer NOT NULL DEFAULT 4 CHECK (capacity > 0 AND capacity <= 50),
  qr_secret_hash text NOT NULL,
  qr_version integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  needs_attention boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cafe_id, slug)
);
CREATE INDEX idx_tables_cafe ON public.tables(cafe_id, active);

-- 4. Anonymous Table Sessions (ZERO PII)
CREATE TABLE public.table_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.tables(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  blocked boolean NOT NULL DEFAULT false,
  confirmed_by_staff boolean NOT NULL DEFAULT false
);
CREATE INDEX idx_table_sessions_table ON public.table_sessions(table_id, ended_at);

-- 5. Categories
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  available_from time,
  available_to time,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_categories_cafe ON public.categories(cafe_id, sort_order);

-- 6. Menu Items
CREATE TABLE public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  price_minor integer NOT NULL CHECK (price_minor >= 0),
  tax_pct numeric(5,2),
  image_url text,
  diet_type public.diet_type NOT NULL DEFAULT 'veg',
  tags text[] NOT NULL DEFAULT '{}'::text[],
  is_available boolean NOT NULL DEFAULT true,
  prep_minutes integer NOT NULL DEFAULT 10 CHECK (prep_minutes >= 1 AND prep_minutes <= 120),
  station public.station_type NOT NULL DEFAULT 'Kitchen',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_menu_items_cafe_cat ON public.menu_items(cafe_id, category_id, sort_order);

-- 7. Modifier Groups & Options
CREATE TABLE public.modifier_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  min_select integer NOT NULL DEFAULT 0 CHECK (min_select >= 0),
  max_select integer NOT NULL DEFAULT 1 CHECK (max_select >= 1)
);

CREATE TABLE public.modifier_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.modifier_groups(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_delta_minor integer NOT NULL DEFAULT 0,
  is_available boolean NOT NULL DEFAULT true
);

-- 8. Daily Order Number Counter
CREATE TABLE public.order_counters (
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  last_seq integer NOT NULL DEFAULT 0,
  PRIMARY KEY (cafe_id, order_date)
);

-- 9. Orders (zero PII)
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  table_id uuid NOT NULL REFERENCES public.tables(id) ON DELETE RESTRICT,
  session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE RESTRICT,
  order_no text NOT NULL,
  status public.order_status NOT NULL DEFAULT 'PLACED',
  is_delayed boolean NOT NULL DEFAULT false,
  eta_minutes integer CHECK (eta_minutes IS NULL OR (eta_minutes >= 1 AND eta_minutes <= 120)),
  eta_at timestamptz,
  new_eta_at timestamptz,
  delay_reason text,
  reject_reason text,
  customer_note text,
  subtotal_minor integer NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor integer NOT NULL CHECK (tax_minor >= 0),
  service_minor integer NOT NULL CHECK (service_minor >= 0),
  total_minor integer NOT NULL CHECK (total_minor >= 0),
  idempotency_key uuid NOT NULL UNIQUE,
  placed_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz
);
CREATE INDEX idx_orders_cafe_status_placed ON public.orders(cafe_id, status, placed_at);
CREATE INDEX idx_orders_session ON public.orders(session_id, placed_at);

-- 10. Order Items (snapshotted names & prices)
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE RESTRICT,
  name_snapshot text NOT NULL,
  unit_price_minor integer NOT NULL CHECK (unit_price_minor >= 0),
  qty integer NOT NULL CHECK (qty >= 1),
  note text,
  status public.order_item_status NOT NULL DEFAULT 'ACTIVE'
);
CREATE INDEX idx_order_items_order ON public.order_items(order_id);

-- 11. Order Item Modifiers (snapshotted)
CREATE TABLE public.order_item_modifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  name_snapshot text NOT NULL,
  price_delta_minor integer NOT NULL DEFAULT 0
);

-- 12. Order Events (event-sourced timeline)
CREATE TABLE public.order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  type text NOT NULL,
  from_status public.order_status,
  to_status public.order_status,
  actor_type public.actor_type NOT NULL,
  actor_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_events_order_created ON public.order_events(order_id, created_at);

-- 13. Push Subscriptions (bound to session_id only, zero PII)
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.table_sessions(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  keys jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Feedback (optional 1-tap rating after SERVED, zero PII)
CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 15. Audit Log (staff actions)
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_log_cafe_created ON public.audit_log(cafe_id, created_at DESC);
