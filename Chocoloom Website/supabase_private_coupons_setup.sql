-- ============================================================================
-- Chocoloom Private Phone-Number-Based Exclusive Coupon System
-- Tables, Indexes, Constraints, RLS Policies & Atomic RPC Functions
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Phone Normalization Helper (Indian numbers -> +91XXXXXXXXXX)
CREATE OR REPLACE FUNCTION public.normalize_indian_phone(p_raw TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_digits TEXT;
BEGIN
    v_digits := regexp_replace(COALESCE(p_raw, ''), '\D', '', 'g');
    IF length(v_digits) >= 10 THEN
        v_digits := right(v_digits, 10);
        RETURN '+91' || v_digits;
    END IF;
    RETURN '';
END;
$$;

-- 2. Private Coupons Master Table
CREATE TABLE IF NOT EXISTS public.private_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    description TEXT DEFAULT '',
    discount_type TEXT NOT NULL CHECK (discount_type IN ('flat', 'percent')),
    discount_value NUMERIC NOT NULL CHECK (discount_value > 0),
    min_order_amount NUMERIC NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
    max_discount_amount NUMERIC NOT NULL DEFAULT 0 CHECK (max_discount_amount >= 0),
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    usage_limit_per_customer INTEGER NOT NULL DEFAULT 1 CHECK (usage_limit_per_customer >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_private_coupons_code ON public.private_coupons (UPPER(code));
CREATE INDEX IF NOT EXISTS idx_private_coupons_active_dates ON public.private_coupons (is_active, starts_at, expires_at);

-- 3. Eligible Customer Phone Numbers Table
CREATE TABLE IF NOT EXISTS public.private_coupon_eligible_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.private_coupons(id) ON DELETE CASCADE,
    phone_normalized TEXT NOT NULL,
    customer_name TEXT DEFAULT '',
    claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_private_coupon_eligible_phone UNIQUE (coupon_id, phone_normalized)
);

CREATE INDEX IF NOT EXISTS idx_pceu_phone ON public.private_coupon_eligible_users (phone_normalized);
CREATE INDEX IF NOT EXISTS idx_pceu_coupon ON public.private_coupon_eligible_users (coupon_id);

-- 4. Temporary Checkout Reservations Table (prevents simultaneous duplicate redemptions)
CREATE TABLE IF NOT EXISTS public.private_coupon_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.private_coupons(id) ON DELETE CASCADE,
    phone_normalized TEXT NOT NULL,
    user_id TEXT,
    order_ref TEXT NOT NULL UNIQUE,
    discount_amount NUMERIC NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'finalized', 'released', 'expired')),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_private_coupon_active_reservation
    ON public.private_coupon_reservations (coupon_id, phone_normalized)
    WHERE status = 'reserved';

CREATE INDEX IF NOT EXISTS idx_pcr_order_ref ON public.private_coupon_reservations (order_ref);

-- 5. Finalized Redemptions Table
CREATE TABLE IF NOT EXISTS public.private_coupon_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.private_coupons(id) ON DELETE CASCADE,
    phone_normalized TEXT NOT NULL,
    user_id TEXT,
    order_id TEXT NOT NULL UNIQUE,
    payment_id TEXT DEFAULT '',
    discount_amount NUMERIC NOT NULL DEFAULT 0,
    redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    restored_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Database-level guarantee: 1 active (non-restored) redemption per coupon per normalized phone
CREATE UNIQUE INDEX IF NOT EXISTS ux_private_coupon_one_redemption
    ON public.private_coupon_redemptions (coupon_id, phone_normalized)
    WHERE restored_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pcred_phone ON public.private_coupon_redemptions (phone_normalized);
CREATE INDEX IF NOT EXISTS idx_pcred_coupon ON public.private_coupon_redemptions (coupon_id);

-- 6. Row Level Security (RLS)
ALTER TABLE public.private_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_coupon_eligible_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_coupon_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- Block direct customer table reads/writes; all customer & admin operations run via SECURITY DEFINER RPCs
-- (Admin Panel uses dedicated admin RPCs; customers only see their own coupons via get_my_private_coupons)
DROP POLICY IF EXISTS "Deny direct anon select private_coupons" ON public.private_coupons;
CREATE POLICY "Deny direct anon select private_coupons" ON public.private_coupons FOR SELECT USING (false);

DROP POLICY IF EXISTS "Deny direct anon select private_coupon_eligible_users" ON public.private_coupon_eligible_users;
CREATE POLICY "Deny direct anon select private_coupon_eligible_users" ON public.private_coupon_eligible_users FOR SELECT USING (false);

DROP POLICY IF EXISTS "Deny direct anon select private_coupon_reservations" ON public.private_coupon_reservations;
CREATE POLICY "Deny direct anon select private_coupon_reservations" ON public.private_coupon_reservations FOR SELECT USING (false);

DROP POLICY IF EXISTS "Deny direct anon select private_coupon_redemptions" ON public.private_coupon_redemptions;
CREATE POLICY "Deny direct anon select private_coupon_redemptions" ON public.private_coupon_redemptions FOR SELECT USING (false);

-- 7. Trusted Verified Phone Resolver (uses authenticated user record in public.users when available)
CREATE OR REPLACE FUNCTION public.resolve_verified_customer_phone(p_user_id TEXT, p_fallback_phone TEXT DEFAULT '')
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_db_phone TEXT;
    v_auth_uid TEXT;
BEGIN
    v_auth_uid := NULLIF(COALESCE(auth.uid()::TEXT, p_user_id, ''), '');
    IF v_auth_uid IS NOT NULL THEN
        BEGIN
            SELECT u.phone INTO v_db_phone
            FROM public.users u
            WHERE u.id::TEXT = v_auth_uid
            LIMIT 1;
        EXCEPTION WHEN OTHERS THEN
            v_db_phone := NULL;
        END;
        IF v_db_phone IS NOT NULL AND length(regexp_replace(v_db_phone, '\D', '', 'g')) >= 10 THEN
            RETURN public.normalize_indian_phone(v_db_phone);
        END IF;
    END IF;
    RETURN public.normalize_indian_phone(p_fallback_phone);
END;
$$;

-- 8. Customer RPC: Get Eligible Private Coupons for Logged-In Customer
CREATE OR REPLACE FUNCTION public.get_my_private_coupons(p_user_id TEXT DEFAULT NULL, p_verified_phone TEXT DEFAULT '')
RETURNS TABLE (
    coupon_id UUID,
    title TEXT,
    code TEXT,
    description TEXT,
    discount_type TEXT,
    discount_value NUMERIC,
    min_order_amount NUMERIC,
    max_discount_amount NUMERIC,
    starts_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    usage_limit_per_customer INTEGER,
    phone_normalized TEXT,
    claimed_at TIMESTAMPTZ,
    status TEXT,
    redeemed_at TIMESTAMPTZ,
    redeemed_order_id TEXT,
    redeemed_discount NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT;
BEGIN
    v_phone := public.resolve_verified_customer_phone(p_user_id, p_verified_phone);
    IF v_phone = '' THEN
        RETURN;
    END IF;

    -- Clean up expired reservations first
    UPDATE public.private_coupon_reservations
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'reserved' AND expires_at < NOW();

    RETURN QUERY
    SELECT
        pc.id AS coupon_id,
        pc.title,
        pc.code,
        pc.description,
        pc.discount_type,
        pc.discount_value,
        pc.min_order_amount,
        pc.max_discount_amount,
        pc.starts_at,
        pc.expires_at,
        pc.usage_limit_per_customer,
        eu.phone_normalized,
        eu.claimed_at,
        CASE
            WHEN red.id IS NOT NULL THEN 'redeemed'
            WHEN res.id IS NOT NULL THEN 'reserved'
            WHEN eu.claimed_at IS NOT NULL THEN 'claimed'
            ELSE 'not_claimed'
        END AS status,
        red.redeemed_at,
        red.order_id AS redeemed_order_id,
        red.discount_amount AS redeemed_discount
    FROM public.private_coupon_eligible_users eu
    JOIN public.private_coupons pc ON pc.id = eu.coupon_id
    LEFT JOIN public.private_coupon_redemptions red
        ON red.coupon_id = pc.id AND red.phone_normalized = eu.phone_normalized AND red.restored_at IS NULL
    LEFT JOIN public.private_coupon_reservations res
        ON res.coupon_id = pc.id AND res.phone_normalized = eu.phone_normalized AND res.status = 'reserved' AND res.expires_at > NOW()
    WHERE eu.phone_normalized = v_phone
      AND pc.is_active = TRUE
      AND pc.starts_at <= NOW()
      AND (pc.expires_at IS NULL OR pc.expires_at > NOW())
    ORDER BY
        CASE WHEN red.id IS NULL THEN 0 ELSE 1 END,
        pc.created_at DESC;
END;
$$;

-- 9. Customer RPC: Claim Private Coupon (does NOT consume usage)
CREATE OR REPLACE FUNCTION public.claim_private_coupon(p_coupon_id UUID, p_user_id TEXT DEFAULT NULL, p_verified_phone TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT;
    v_claimed_at TIMESTAMPTZ;
BEGIN
    v_phone := public.resolve_verified_customer_phone(p_user_id, p_verified_phone);
    IF v_phone = '' THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Please sign in with your verified mobile number.');
    END IF;

    UPDATE public.private_coupon_eligible_users eu
    SET claimed_at = COALESCE(eu.claimed_at, NOW())
    FROM public.private_coupons pc
    WHERE eu.coupon_id = pc.id
      AND eu.coupon_id = p_coupon_id
      AND eu.phone_normalized = v_phone
      AND pc.is_active = TRUE
      AND pc.starts_at <= NOW()
      AND (pc.expires_at IS NULL OR pc.expires_at > NOW())
    RETURNING eu.claimed_at INTO v_claimed_at;

    IF v_claimed_at IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'message', 'This coupon is not available for your account.');
    END IF;

    RETURN jsonb_build_object('ok', true, 'claimed_at', v_claimed_at);
END;
$$;

-- 10. Server-Side Validation & Discount Calculation RPC
CREATE OR REPLACE FUNCTION public.validate_private_coupon_for_cart(
    p_code TEXT,
    p_user_id TEXT DEFAULT NULL,
    p_verified_phone TEXT DEFAULT '',
    p_order_subtotal NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT;
    v_code TEXT;
    v_coupon RECORD;
    v_eligible RECORD;
    v_redemption_count INTEGER;
    v_discount NUMERIC := 0;
BEGIN
    v_code := UPPER(TRIM(COALESCE(p_code, '')));
    v_phone := public.resolve_verified_customer_phone(p_user_id, p_verified_phone);

    SELECT * INTO v_coupon FROM public.private_coupons WHERE UPPER(code) = v_code LIMIT 1;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'is_private', false, 'message', 'Coupon not found.');
    END IF;

    IF v_phone = '' THEN
        RETURN jsonb_build_object('ok', false, 'is_private', true, 'message', 'This coupon is not available for your account.');
    END IF;

    SELECT * INTO v_eligible
    FROM public.private_coupon_eligible_users
    WHERE coupon_id = v_coupon.id AND phone_normalized = v_phone
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'is_private', true, 'message', 'This coupon is not available for your account.');
    END IF;

    IF NOT v_coupon.is_active THEN
        RETURN jsonb_build_object('ok', false, 'is_private', true, 'message', 'This coupon is currently inactive.');
    END IF;

    IF v_coupon.starts_at > NOW() THEN
        RETURN jsonb_build_object('ok', false, 'is_private', true, 'message', 'This exclusive coupon has not started yet.');
    END IF;

    IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at <= NOW() THEN
        RETURN jsonb_build_object('ok', false, 'is_private', true, 'message', 'This exclusive coupon has expired.');
    END IF;

    SELECT COUNT(*) INTO v_redemption_count
    FROM public.private_coupon_redemptions
    WHERE coupon_id = v_coupon.id
      AND phone_normalized = v_phone
      AND restored_at IS NULL;

    IF v_redemption_count >= GREATEST(1, COALESCE(v_coupon.usage_limit_per_customer, 1)) THEN
        RETURN jsonb_build_object('ok', false, 'is_private', true, 'already_redeemed', true, 'message', 'Already Redeemed');
    END IF;

    IF COALESCE(p_order_subtotal, 0) < COALESCE(v_coupon.min_order_amount, 0) THEN
        RETURN jsonb_build_object(
            'ok', false,
            'is_private', true,
            'message', 'Minimum order amount of ₹' || ROUND(v_coupon.min_order_amount) || ' required for ' || v_coupon.code
        );
    END IF;

    IF v_coupon.discount_type = 'percent' THEN
        v_discount := ROUND(COALESCE(p_order_subtotal, 0) * (v_coupon.discount_value / 100.0));
        IF COALESCE(v_coupon.max_discount_amount, 0) > 0 THEN
            v_discount := LEAST(v_discount, v_coupon.max_discount_amount);
        END IF;
    ELSE
        v_discount := LEAST(COALESCE(p_order_subtotal, 0), v_coupon.discount_value);
    END IF;
    v_discount := GREATEST(0, ROUND(v_discount));

    -- Mark claimed automatically when applied if not yet claimed
    UPDATE public.private_coupon_eligible_users
    SET claimed_at = COALESCE(claimed_at, NOW())
    WHERE id = v_eligible.id;

    RETURN jsonb_build_object(
        'ok', true,
        'is_private', true,
        'coupon_id', v_coupon.id,
        'code', v_coupon.code,
        'title', v_coupon.title,
        'discount_type', v_coupon.discount_type,
        'discount_value', v_coupon.discount_value,
        'min_order_amount', v_coupon.min_order_amount,
        'max_discount_amount', v_coupon.max_discount_amount,
        'discount_amount', v_discount
    );
END;
$$;

-- 11. Atomic Reservation RPC (prevents simultaneous duplicate redemptions across devices)
CREATE OR REPLACE FUNCTION public.reserve_private_coupon(
    p_code TEXT,
    p_user_id TEXT DEFAULT NULL,
    p_verified_phone TEXT DEFAULT '',
    p_order_ref TEXT DEFAULT '',
    p_order_subtotal NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_val JSONB;
    v_phone TEXT;
    v_coupon_id UUID;
    v_discount NUMERIC;
    v_res_id UUID;
BEGIN
    v_val := public.validate_private_coupon_for_cart(p_code, p_user_id, p_verified_phone, p_order_subtotal);
    IF NOT COALESCE((v_val->>'ok')::BOOLEAN, false) THEN
        RETURN v_val;
    END IF;

    v_phone := public.resolve_verified_customer_phone(p_user_id, p_verified_phone);
    v_coupon_id := (v_val->>'coupon_id')::UUID;
    v_discount := COALESCE((v_val->>'discount_amount')::NUMERIC, 0);

    -- Expire stale reservations
    UPDATE public.private_coupon_reservations
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'reserved' AND expires_at < NOW();

    -- Serialize concurrent attempts for same coupon + phone
    PERFORM pg_advisory_xact_lock(hashtext(v_coupon_id::TEXT || ':' || v_phone));

    -- Release any previous active reservation by same order_ref
    UPDATE public.private_coupon_reservations
    SET status = 'released', updated_at = NOW()
    WHERE order_ref = p_order_ref AND status = 'reserved';

    IF EXISTS (
        SELECT 1 FROM public.private_coupon_reservations
        WHERE coupon_id = v_coupon_id AND phone_normalized = v_phone AND status = 'reserved' AND expires_at > NOW()
    ) THEN
        RETURN jsonb_build_object('ok', false, 'message', 'This coupon is currently reserved in another active checkout session.');
    END IF;

    INSERT INTO public.private_coupon_reservations (coupon_id, phone_normalized, user_id, order_ref, discount_amount, status, expires_at)
    VALUES (v_coupon_id, v_phone, p_user_id, p_order_ref, v_discount, 'reserved', NOW() + INTERVAL '15 minutes')
    RETURNING id INTO v_res_id;

    RETURN v_val || jsonb_build_object('reservation_id', v_res_id, 'order_ref', p_order_ref);
END;
$$;

-- 12. Idempotent Finalization RPC (called ONLY after payment success or COD confirmation)
CREATE OR REPLACE FUNCTION public.finalize_private_coupon_redemption(
    p_order_ref TEXT,
    p_order_id TEXT,
    p_payment_id TEXT DEFAULT '',
    p_user_id TEXT DEFAULT NULL,
    p_verified_phone TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_existing RECORD;
    v_res RECORD;
    v_red_id UUID;
BEGIN
    -- Idempotency check: already finalized for this order_id
    SELECT * INTO v_existing FROM public.private_coupon_redemptions WHERE order_id = p_order_id LIMIT 1;
    IF FOUND THEN
        RETURN jsonb_build_object('ok', true, 'idempotent', true, 'redemption_id', v_existing.id, 'discount_amount', v_existing.discount_amount);
    END IF;

    SELECT * INTO v_res
    FROM public.private_coupon_reservations
    WHERE order_ref = p_order_ref AND status = 'reserved'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'message', 'No active coupon reservation found for this order.');
    END IF;

    UPDATE public.private_coupon_reservations
    SET status = 'finalized', updated_at = NOW()
    WHERE id = v_res.id;

    INSERT INTO public.private_coupon_redemptions (coupon_id, phone_normalized, user_id, order_id, payment_id, discount_amount, redeemed_at)
    VALUES (v_res.coupon_id, v_res.phone_normalized, COALESCE(p_user_id, v_res.user_id), p_order_id, COALESCE(p_payment_id, ''), v_res.discount_amount, NOW())
    ON CONFLICT (order_id) DO NOTHING
    RETURNING id INTO v_red_id;

    RETURN jsonb_build_object('ok', true, 'redemption_id', v_red_id, 'discount_amount', v_res.discount_amount);
END;
$$;

-- 13. Release Reservation RPC (on failed payment / cancelled modal / abandoned checkout)
CREATE OR REPLACE FUNCTION public.release_private_coupon_reservation(p_order_ref TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.private_coupon_reservations
    SET status = 'released', updated_at = NOW()
    WHERE order_ref = p_order_ref AND status = 'reserved';

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- 14. Admin RPCs (Manage Private Coupons, Eligible Phones, Analytics & Manual Restore)
CREATE OR REPLACE FUNCTION public.admin_list_private_coupons()
RETURNS TABLE (
    id UUID,
    title TEXT,
    code TEXT,
    description TEXT,
    discount_type TEXT,
    discount_value NUMERIC,
    min_order_amount NUMERIC,
    max_discount_amount NUMERIC,
    starts_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN,
    usage_limit_per_customer INTEGER,
    created_at TIMESTAMPTZ,
    eligible_count BIGINT,
    claimed_count BIGINT,
    redeemed_count BIGINT,
    total_discount NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        pc.id,
        pc.title,
        pc.code,
        pc.description,
        pc.discount_type,
        pc.discount_value,
        pc.min_order_amount,
        pc.max_discount_amount,
        pc.starts_at,
        pc.expires_at,
        pc.is_active,
        pc.usage_limit_per_customer,
        pc.created_at,
        COUNT(DISTINCT eu.id) AS eligible_count,
        COUNT(DISTINCT CASE WHEN eu.claimed_at IS NOT NULL THEN eu.id END) AS claimed_count,
        COUNT(DISTINCT red.id) AS redeemed_count,
        COALESCE(SUM(red.discount_amount), 0) AS total_discount
    FROM public.private_coupons pc
    LEFT JOIN public.private_coupon_eligible_users eu ON eu.coupon_id = pc.id
    LEFT JOIN public.private_coupon_redemptions red ON red.coupon_id = pc.id AND red.restored_at IS NULL
    GROUP BY pc.id
    ORDER BY pc.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_private_coupon(
    p_id UUID DEFAULT NULL,
    p_title TEXT DEFAULT '',
    p_code TEXT DEFAULT '',
    p_description TEXT DEFAULT '',
    p_discount_type TEXT DEFAULT 'flat',
    p_discount_value NUMERIC DEFAULT 0,
    p_min_order_amount NUMERIC DEFAULT 0,
    p_max_discount_amount NUMERIC DEFAULT 0,
    p_starts_at TIMESTAMPTZ DEFAULT NOW(),
    p_expires_at TIMESTAMPTZ DEFAULT NULL,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_usage_limit_per_customer INTEGER DEFAULT 1,
    p_eligible_phones JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_coupon_id UUID;
    v_code TEXT;
    v_item JSONB;
    v_phone TEXT;
    v_name TEXT;
    v_kept_phones TEXT[] := ARRAY[]::TEXT[];
BEGIN
    v_code := UPPER(TRIM(COALESCE(p_code, '')));
    IF v_code = '' THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Coupon code is required.');
    END IF;

    IF p_id IS NOT NULL THEN
        UPDATE public.private_coupons
        SET title = p_title,
            code = v_code,
            description = COALESCE(p_description, ''),
            discount_type = p_discount_type,
            discount_value = p_discount_value,
            min_order_amount = COALESCE(p_min_order_amount, 0),
            max_discount_amount = COALESCE(p_max_discount_amount, 0),
            starts_at = COALESCE(p_starts_at, NOW()),
            expires_at = p_expires_at,
            is_active = COALESCE(p_is_active, TRUE),
            usage_limit_per_customer = GREATEST(1, COALESCE(p_usage_limit_per_customer, 1)),
            updated_at = NOW()
        WHERE id = p_id
        RETURNING id INTO v_coupon_id;
    ELSE
        INSERT INTO public.private_coupons (
            title, code, description, discount_type, discount_value,
            min_order_amount, max_discount_amount, starts_at, expires_at,
            is_active, usage_limit_per_customer
        ) VALUES (
            p_title, v_code, COALESCE(p_description, ''), p_discount_type, p_discount_value,
            COALESCE(p_min_order_amount, 0), COALESCE(p_max_discount_amount, 0),
            COALESCE(p_starts_at, NOW()), p_expires_at,
            COALESCE(p_is_active, TRUE), GREATEST(1, COALESCE(p_usage_limit_per_customer, 1))
        )
        RETURNING id INTO v_coupon_id;
    END IF;

    -- Sync eligible phones (normalizes & deduplicates automatically)
    IF p_eligible_phones IS NOT NULL AND jsonb_typeof(p_eligible_phones) = 'array' THEN
        FOR v_item IN SELECT * FROM jsonb_array_elements(p_eligible_phones)
        LOOP
            IF jsonb_typeof(v_item) = 'string' THEN
                v_phone := public.normalize_indian_phone(v_item #>> '{}');
                v_name := '';
            ELSE
                v_phone := public.normalize_indian_phone(COALESCE(v_item->>'phone', v_item->>'phone_normalized', ''));
                v_name := COALESCE(v_item->>'name', v_item->>'customer_name', '');
            END IF;

            IF v_phone <> '' THEN
                v_kept_phones := array_append(v_kept_phones, v_phone);
                INSERT INTO public.private_coupon_eligible_users (coupon_id, phone_normalized, customer_name)
                VALUES (v_coupon_id, v_phone, v_name)
                ON CONFLICT (coupon_id, phone_normalized)
                DO UPDATE SET customer_name = CASE WHEN EXCLUDED.customer_name <> '' THEN EXCLUDED.customer_name ELSE public.private_coupon_eligible_users.customer_name END;
            END IF;
        END LOOP;

        DELETE FROM public.private_coupon_eligible_users
        WHERE coupon_id = v_coupon_id
          AND NOT (phone_normalized = ANY(v_kept_phones));
    END IF;

    RETURN jsonb_build_object('ok', true, 'coupon_id', v_coupon_id, 'code', v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_toggle_private_coupon(p_coupon_id UUID, p_is_active BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.private_coupons SET is_active = p_is_active, updated_at = NOW() WHERE id = p_coupon_id;
    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_private_coupon(p_coupon_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.private_coupons WHERE id = p_coupon_id;
    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_private_coupon_tracking(p_coupon_id UUID DEFAULT NULL)
RETURNS TABLE (
    eligible_id UUID,
    coupon_id UUID,
    coupon_code TEXT,
    coupon_title TEXT,
    customer_name TEXT,
    phone_normalized TEXT,
    status TEXT,
    claimed_at TIMESTAMPTZ,
    redeemed_at TIMESTAMPTZ,
    order_id TEXT,
    discount_amount NUMERIC,
    redemption_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.private_coupon_reservations
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'reserved' AND expires_at < NOW();

    RETURN QUERY
    SELECT
        eu.id AS eligible_id,
        pc.id AS coupon_id,
        pc.code AS coupon_code,
        pc.title AS coupon_title,
        COALESCE(NULLIF(eu.customer_name, ''), u.name, 'Customer') AS customer_name,
        eu.phone_normalized,
        CASE
            WHEN red.id IS NOT NULL THEN 'Redeemed'
            WHEN res.id IS NOT NULL THEN 'Reserved'
            WHEN pc.expires_at IS NOT NULL AND pc.expires_at <= NOW() THEN 'Expired'
            WHEN eu.claimed_at IS NOT NULL THEN 'Claimed'
            ELSE 'Not Claimed'
        END AS status,
        eu.claimed_at,
        red.redeemed_at,
        red.order_id,
        COALESCE(red.discount_amount, res.discount_amount, 0) AS discount_amount,
        red.id AS redemption_id
    FROM public.private_coupon_eligible_users eu
    JOIN public.private_coupons pc ON pc.id = eu.coupon_id
    LEFT JOIN public.private_coupon_redemptions red
        ON red.coupon_id = pc.id AND red.phone_normalized = eu.phone_normalized AND red.restored_at IS NULL
    LEFT JOIN public.private_coupon_reservations res
        ON res.coupon_id = pc.id AND res.phone_normalized = eu.phone_normalized AND res.status = 'reserved' AND res.expires_at > NOW()
    LEFT JOIN LATERAL (
        SELECT name FROM public.users usr
        WHERE public.normalize_indian_phone(usr.phone) = eu.phone_normalized
        LIMIT 1
    ) u ON TRUE
    WHERE (p_coupon_id IS NULL OR pc.id = p_coupon_id)
    ORDER BY
        CASE
            WHEN red.id IS NOT NULL THEN 1
            WHEN res.id IS NOT NULL THEN 2
            WHEN eu.claimed_at IS NOT NULL THEN 3
            ELSE 4
        END,
        eu.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_restore_private_coupon(p_redemption_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.private_coupon_redemptions
    SET restored_at = NOW()
    WHERE id = p_redemption_id AND restored_at IS NULL;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- Grant execute permissions on RPCs to anon & authenticated roles
GRANT EXECUTE ON FUNCTION public.normalize_indian_phone(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_private_coupons(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_private_coupon(UUID, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_private_coupon_for_cart(TEXT, TEXT, TEXT, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_private_coupon(TEXT, TEXT, TEXT, TEXT, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_private_coupon_redemption(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_private_coupon_reservation(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_private_coupons() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_private_coupon(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, INTEGER, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_toggle_private_coupon(UUID, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_private_coupon(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_private_coupon_tracking(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_restore_private_coupon(UUID) TO anon, authenticated;

-- Reload Supabase PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
