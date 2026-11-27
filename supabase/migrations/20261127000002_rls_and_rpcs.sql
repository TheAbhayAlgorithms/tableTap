-- TableTap Row Level Security (default-deny) & Authoritative State Machine RPCs

-- Enable RLS on EVERY table
ALTER TABLE public.cafes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Helper functions to resolve current actor context safely
CREATE OR REPLACE FUNCTION public.current_session_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw text;
BEGIN
  v_raw := NULLIF(current_setting('app.session_id', true), '');
  IF v_raw IS NOT NULL THEN
    RETURN v_raw::uuid;
  END IF;
  v_raw := NULLIF(auth.jwt() ->> 'session_id', '');
  IF v_raw IS NOT NULL THEN
    RETURN v_raw::uuid;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_session_cafe_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ts.cafe_id
  FROM public.table_sessions ts
  WHERE ts.id = public.current_session_id()
    AND ts.ended_at IS NULL
    AND ts.blocked = false
    AND ts.last_seen_at > now() - interval '3 hours'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_session_table_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ts.table_id
  FROM public.table_sessions ts
  WHERE ts.id = public.current_session_id()
    AND ts.ended_at IS NULL
    AND ts.blocked = false
    AND ts.last_seen_at > now() - interval '3 hours'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_staff_cafe_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sp.cafe_id
  FROM public.staff_profiles sp
  WHERE sp.id = auth.uid()
    AND sp.active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS public.staff_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sp.role
  FROM public.staff_profiles sp
  WHERE sp.id = auth.uid()
    AND sp.active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_manager_or_owner(p_cafe_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    WHERE sp.id = auth.uid()
      AND sp.active = true
      AND sp.cafe_id = p_cafe_id
      AND sp.role IN ('owner', 'manager')
  );
$$;

-- =========================
-- RLS POLICIES
-- =========================

-- cafes: active session or staff of that cafe can read basic info; manager/owner can update
CREATE POLICY cafes_select_scoped ON public.cafes
  FOR SELECT
  USING (
    id = public.current_session_cafe_id()
    OR id = public.current_staff_cafe_id()
  );

CREATE POLICY cafes_update_admin ON public.cafes
  FOR UPDATE
  USING (public.is_manager_or_owner(id))
  WITH CHECK (public.is_manager_or_owner(id));

-- staff_profiles: NEVER readable by customers. Staff can read own profile; owner/manager can manage cafe staff.
CREATE POLICY staff_select_self_or_admin ON public.staff_profiles
  FOR SELECT
  USING (
    id = auth.uid()
    OR public.is_manager_or_owner(cafe_id)
  );

CREATE POLICY staff_manage_admin ON public.staff_profiles
  FOR ALL
  USING (public.is_manager_or_owner(cafe_id))
  WITH CHECK (public.is_manager_or_owner(cafe_id));

-- tables: staff of cafe can read; manager/owner can manage; customer sees only their own table
CREATE POLICY tables_select_scoped ON public.tables
  FOR SELECT
  USING (
    id = public.current_session_table_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY tables_manage_admin ON public.tables
  FOR ALL
  USING (public.is_manager_or_owner(cafe_id))
  WITH CHECK (public.is_manager_or_owner(cafe_id));

-- table_sessions: customer reads only own session; staff reads cafe sessions; manager/owner updates
CREATE POLICY sessions_select_scoped ON public.table_sessions
  FOR SELECT
  USING (
    id = public.current_session_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY sessions_update_staff ON public.table_sessions
  FOR UPDATE
  USING (cafe_id = public.current_staff_cafe_id())
  WITH CHECK (cafe_id = public.current_staff_cafe_id());

-- categories, menu_items, modifier_groups, modifier_options:
-- Customer session or staff of the cafe can SELECT; manager/owner can manage.
CREATE POLICY categories_select_scoped ON public.categories
  FOR SELECT
  USING (
    cafe_id = public.current_session_cafe_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY categories_manage_admin ON public.categories
  FOR ALL
  USING (public.is_manager_or_owner(cafe_id))
  WITH CHECK (public.is_manager_or_owner(cafe_id));

CREATE POLICY menu_items_select_scoped ON public.menu_items
  FOR SELECT
  USING (
    cafe_id = public.current_session_cafe_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY menu_items_manage_admin ON public.menu_items
  FOR ALL
  USING (public.is_manager_or_owner(cafe_id))
  WITH CHECK (public.is_manager_or_owner(cafe_id));

CREATE POLICY modifier_groups_select_scoped ON public.modifier_groups
  FOR SELECT
  USING (
    cafe_id = public.current_session_cafe_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY modifier_groups_manage_admin ON public.modifier_groups
  FOR ALL
  USING (public.is_manager_or_owner(cafe_id))
  WITH CHECK (public.is_manager_or_owner(cafe_id));

CREATE POLICY modifier_options_select_scoped ON public.modifier_options
  FOR SELECT
  USING (
    cafe_id = public.current_session_cafe_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY modifier_options_manage_admin ON public.modifier_options
  FOR ALL
  USING (public.is_manager_or_owner(cafe_id))
  WITH CHECK (public.is_manager_or_owner(cafe_id));

-- orders: customer reads only own session's orders (no other session, no other cafe);
-- customer inserts only for own session_id + table_id + cafe_id;
-- no direct UPDATE/DELETE for customer (cancel goes through RPC).
CREATE POLICY orders_select_scoped ON public.orders
  FOR SELECT
  USING (
    session_id = public.current_session_id()
    OR cafe_id = public.current_staff_cafe_id()
  );

CREATE POLICY orders_insert_customer ON public.orders
  FOR INSERT
  WITH CHECK (
    session_id = public.current_session_id()
    AND table_id = public.current_session_table_id()
    AND cafe_id = public.current_session_cafe_id()
    AND status = 'PLACED'
  );

-- order_items & order_item_modifiers: follow order visibility
CREATE POLICY order_items_select_scoped ON public.order_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.session_id = public.current_session_id() OR o.cafe_id = public.current_staff_cafe_id())
    )
  );

CREATE POLICY order_item_modifiers_select_scoped ON public.order_item_modifiers
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.id = order_item_id
        AND (o.session_id = public.current_session_id() OR o.cafe_id = public.current_staff_cafe_id())
    )
  );

-- order_events: customer reads only own session's order events; staff reads cafe order events
CREATE POLICY order_events_select_scoped ON public.order_events
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.session_id = public.current_session_id() OR o.cafe_id = public.current_staff_cafe_id())
    )
  );

-- push_subscriptions: customer reads/inserts/deletes only for own session_id
CREATE POLICY push_subs_own_session ON public.push_subscriptions
  FOR ALL
  USING (session_id = public.current_session_id())
  WITH CHECK (session_id = public.current_session_id() AND cafe_id = public.current_session_cafe_id());

-- feedback: customer can insert for own SERVED order; staff of cafe can read
CREATE POLICY feedback_select_staff ON public.feedback
  FOR SELECT
  USING (cafe_id = public.current_staff_cafe_id());

CREATE POLICY feedback_insert_customer ON public.feedback
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND o.session_id = public.current_session_id()
        AND o.status = 'SERVED'
    )
  );

-- audit_log: manager/owner of cafe only; never readable by customers or kitchen
CREATE POLICY audit_log_select_admin ON public.audit_log
  FOR SELECT
  USING (public.is_manager_or_owner(cafe_id));

-- =========================
-- AUTHORITATIVE RPCs
-- =========================

CREATE OR REPLACE FUNCTION public.next_order_no(p_cafe_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq integer;
BEGIN
  INSERT INTO public.order_counters (cafe_id, order_date, last_seq)
  VALUES (p_cafe_id, CURRENT_DATE, 1)
  ON CONFLICT (cafe_id, order_date)
  DO UPDATE SET last_seq = public.order_counters.last_seq + 1
  RETURNING last_seq INTO v_seq;

  RETURN 'A-' || LPAD(v_seq::text, 3, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_order(
  p_order_id uuid,
  p_to_status public.order_status,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_from_status public.order_status;
  v_role public.staff_role;
  v_cafe_id uuid;
  v_eta integer;
  v_reason text;
  v_now timestamptz := now();
BEGIN
  v_role := public.current_staff_role();
  v_cafe_id := public.current_staff_cafe_id();

  IF v_role IS NULL OR v_cafe_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: staff authentication required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND cafe_id = v_cafe_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_from_status := v_order.status;

  IF v_role = 'waiter' AND p_to_status <> 'SERVED' THEN
    RAISE EXCEPTION 'Waiter role can only mark READY orders as SERVED';
  END IF;

  -- Enforce exact state machine
  IF v_order.status = 'PLACED' AND p_to_status = 'ACCEPTED' THEN
    v_eta := (p_payload ->> 'eta_minutes')::integer;
    IF v_eta IS NULL OR v_eta < 1 OR v_eta > 120 THEN
      RAISE EXCEPTION 'ACCEPTED requires eta_minutes between 1 and 120';
    END IF;
    UPDATE public.orders
    SET status = 'ACCEPTED',
        eta_minutes = v_eta,
        eta_at = v_now + make_interval(mins => v_eta),
        accepted_at = v_now
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  ELSIF v_order.status = 'PLACED' AND p_to_status = 'REJECTED' THEN
    v_reason := NULLIF(btrim(p_payload ->> 'reason'), '');
    IF v_reason IS NULL OR v_reason NOT IN ('Out of stock', 'Kitchen closing', 'Too busy', 'Other') THEN
      RAISE EXCEPTION 'REJECTED requires a valid preset reason';
    END IF;
    UPDATE public.orders
    SET status = 'REJECTED',
        reject_reason = v_reason
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  ELSIF v_order.status = 'ACCEPTED' AND p_to_status = 'PREPARING' THEN
    UPDATE public.orders
    SET status = 'PREPARING'
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  ELSIF v_order.status = 'PREPARING' AND p_to_status = 'READY' THEN
    UPDATE public.orders
    SET status = 'READY',
        ready_at = v_now
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  ELSIF v_order.status = 'READY' AND p_to_status = 'SERVED' THEN
    UPDATE public.orders
    SET status = 'SERVED',
        served_at = v_now
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  ELSE
    RAISE EXCEPTION 'Illegal transition from % to %', v_order.status, p_to_status;
  END IF;

  INSERT INTO public.order_events (
    cafe_id, order_id, type, from_status, to_status, actor_type, actor_id, payload
  ) VALUES (
    v_cafe_id, p_order_id, 'status_change', v_from_status, p_to_status, 'staff', auth.uid(), COALESCE(p_payload, '{}'::jsonb)
  );

  RETURN v_order;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_delay(
  p_order_id uuid,
  p_add_minutes integer DEFAULT NULL,
  p_new_eta_minutes integer DEFAULT NULL,
  p_reason text DEFAULT 'Other'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_from_status public.order_status;
  v_role public.staff_role;
  v_cafe_id uuid;
  v_new_eta_at timestamptz;
BEGIN
  v_role := public.current_staff_role();
  v_cafe_id := public.current_staff_cafe_id();

  IF v_role IS NULL OR v_role = 'waiter' OR v_cafe_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: kitchen or manager required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND cafe_id = v_cafe_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.status NOT IN ('ACCEPTED', 'PREPARING') THEN
    RAISE EXCEPTION 'Delay can only be set when ACCEPTED or PREPARING';
  END IF;

  IF p_add_minutes IS NOT NULL THEN
    v_new_eta_at := COALESCE(v_order.new_eta_at, v_order.eta_at, now()) + make_interval(mins => p_add_minutes);
  ELSIF p_new_eta_minutes IS NOT NULL THEN
    v_new_eta_at := now() + make_interval(mins => p_new_eta_minutes);
  ELSE
    RAISE EXCEPTION 'Either add_minutes or new_eta_minutes must be provided';
  END IF;

  UPDATE public.orders
  SET is_delayed = true,
      new_eta_at = v_new_eta_at,
      delay_reason = p_reason
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_events (
    cafe_id, order_id, type, from_status, to_status, actor_type, actor_id, payload
  ) VALUES (
    v_cafe_id,
    p_order_id,
    'delay_flagged',
    v_order.status,
    v_order.status,
    'staff',
    auth.uid(),
    jsonb_build_object('new_eta_at', v_new_eta_at, 'reason', p_reason)
  );

  RETURN v_order;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_order_by_customer(p_order_id uuid)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_id uuid := public.current_session_id();
  v_order public.orders;
BEGIN
  IF v_session_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: active session required';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND session_id = v_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for current session';
  END IF;

  IF v_order.status <> 'PLACED' THEN
    RAISE EXCEPTION 'Orders can only be cancelled while PLACED';
  END IF;

  UPDATE public.orders
  SET status = 'CANCELLED_BY_CUSTOMER'
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_events (
    cafe_id, order_id, type, from_status, to_status, actor_type, actor_id, payload
  ) VALUES (
    v_order.cafe_id, p_order_id, 'status_change', 'PLACED', 'CANCELLED_BY_CUSTOMER', 'customer', v_session_id, '{}'::jsonb
  );

  RETURN v_order;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_item_availability(
  p_item_id uuid,
  p_is_available boolean
)
RETURNS public.menu_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.staff_role := public.current_staff_role();
  v_cafe_id uuid := public.current_staff_cafe_id();
  v_item public.menu_items;
BEGIN
  IF v_role IS NULL OR v_role = 'waiter' OR v_cafe_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.menu_items
  SET is_available = p_is_available
  WHERE id = p_item_id AND cafe_id = v_cafe_id
  RETURNING * INTO v_item;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Menu item not found';
  END IF;

  INSERT INTO public.audit_log (cafe_id, actor_id, action, meta)
  VALUES (v_cafe_id, auth.uid(), 'toggle_item_availability', jsonb_build_object('item_id', p_item_id, 'is_available', p_is_available));

  RETURN v_item;
END;
$$;
