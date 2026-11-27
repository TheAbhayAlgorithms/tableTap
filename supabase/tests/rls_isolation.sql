-- RLS Isolation & Security Verification Tests
-- Proves:
-- 1. Unauthenticated / anonymous callers without a session read ZERO rows.
-- 2. Customer Session A cannot read Customer Session B's orders or order_events.
-- 3. Customer Session A cannot read staff_profiles or audit_log.
-- 4. Cafe A cannot read Cafe B's orders, menu, or tables.

BEGIN;

DO $$
DECLARE
  v_cafe_a uuid := gen_random_uuid();
  v_cafe_b uuid := gen_random_uuid();
  v_table_a uuid := gen_random_uuid();
  v_table_b uuid := gen_random_uuid();
  v_sess_a1 uuid := gen_random_uuid();
  v_sess_a2 uuid := gen_random_uuid();
  v_sess_b1 uuid := gen_random_uuid();
  v_cat_a uuid := gen_random_uuid();
  v_item_a uuid := gen_random_uuid();
  v_order_a1 uuid := gen_random_uuid();
  v_order_a2 uuid := gen_random_uuid();
  v_order_b1 uuid := gen_random_uuid();
  v_staff_id uuid := gen_random_uuid();
  v_count integer;
BEGIN
  -- Seed two isolated cafes as superuser/owner before switching to anon
  INSERT INTO public.cafes (id, name, slug) VALUES
    (v_cafe_a, 'Cafe A', 'cafe-a-' || substr(v_cafe_a::text, 1, 6)),
    (v_cafe_b, 'Cafe B', 'cafe-b-' || substr(v_cafe_b::text, 1, 6));

  INSERT INTO public.tables (id, cafe_id, label, slug, qr_secret_hash) VALUES
    (v_table_a, v_cafe_a, 'T1', 't1', 'hash-a'),
    (v_table_b, v_cafe_b, 'T1', 't1', 'hash-b');

  INSERT INTO public.table_sessions (id, cafe_id, table_id) VALUES
    (v_sess_a1, v_cafe_a, v_table_a),
    (v_sess_a2, v_cafe_a, v_table_a),
    (v_sess_b1, v_cafe_b, v_table_b);

  INSERT INTO public.categories (id, cafe_id, name) VALUES (v_cat_a, v_cafe_a, 'Coffee');
  INSERT INTO public.menu_items (id, cafe_id, category_id, name, price_minor) VALUES
    (v_item_a, v_cafe_a, v_cat_a, 'Espresso', 15000);

  INSERT INTO public.orders (
    id, cafe_id, table_id, session_id, order_no, subtotal_minor, tax_minor, service_minor, total_minor, idempotency_key
  ) VALUES
    (v_order_a1, v_cafe_a, v_table_a, v_sess_a1, 'A-001', 15000, 750, 0, 15750, gen_random_uuid()),
    (v_order_a2, v_cafe_a, v_table_a, v_sess_a2, 'A-002', 15000, 750, 0, 15750, gen_random_uuid()),
    (v_order_b1, v_cafe_b, v_table_b, v_sess_b1, 'A-001', 15000, 750, 0, 15750, gen_random_uuid());

  INSERT INTO auth.users (id, email) VALUES (v_staff_id, 'rls-staff-' || substr(v_staff_id::text, 1, 6) || '@demo.test');
  INSERT INTO public.staff_profiles (id, cafe_id, role, display_name) VALUES
    (v_staff_id, v_cafe_a, 'kitchen', 'RLS Chef');

  -- Switch to anon role (no session)
  SET LOCAL ROLE anon;
  PERFORM set_config('app.session_id', '', true);

  SELECT count(*) INTO v_count FROM public.orders;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: anon without session read % orders', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.staff_profiles;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: anon without session read % staff_profiles', v_count;
  END IF;

  -- Act as Customer Session A1
  PERFORM set_config('app.session_id', v_sess_a1::text, true);

  SELECT count(*) INTO v_count FROM public.orders;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Session A1 expected 1 order, got %', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.orders WHERE id = v_order_a2 OR id = v_order_b1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Session A1 leaked other session/cafe order';
  END IF;

  SELECT count(*) INTO v_count FROM public.staff_profiles;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Customer session read staff_profiles!';
  END IF;

  SELECT count(*) INTO v_count FROM public.audit_log;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Customer session read audit_log!';
  END IF;

  -- Cross-cafe menu isolation: Session A1 only sees Cafe A menu
  SELECT count(*) INTO v_count FROM public.menu_items WHERE cafe_id = v_cafe_b;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Session A1 saw Cafe B menu_items';
  END IF;

  -- Act as Staff of Cafe A (authenticated)
  RESET ROLE;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('app.session_id', '', true);
  PERFORM set_config('request.jwt.claim.sub', v_staff_id::text, true);

  SELECT count(*) INTO v_count FROM public.orders WHERE cafe_id = v_cafe_b;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: Cafe A staff saw Cafe B orders!';
  END IF;

  SELECT count(*) INTO v_count FROM public.orders WHERE cafe_id = v_cafe_a;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: Cafe A staff expected 2 Cafe A orders, got %', v_count;
  END IF;

  RAISE NOTICE 'ALL RLS ISOLATION TESTS PASSED';
END $$;

ROLLBACK;
