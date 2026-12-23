CREATE TABLE public.representations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE CHECK (btrim(name) <> ''),
    city text NOT NULL,
    province text NOT NULL,
    address text NOT NULL,
    phone text NOT NULL,
    booking_open boolean NOT NULL DEFAULT false
);
INSERT INTO public.representations VALUES (
    '00000000-0000-4000-8000-000000000001', 'CIEL Owendo', 'Owendo', 'Estuaire',
    coalesce((SELECT nullif(value, '') FROM public.settings WHERE key = 'clinic_address'),
             'Derrière la pédiatrie, Centre des Métiers Jean Violas'),
    coalesce((SELECT nullif(value, '') FROM public.settings WHERE key = 'clinic_phone'), '+241 077172909'),
    true
);
CREATE TABLE public.representation_staff (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    representation_id uuid NOT NULL REFERENCES public.representations(id),
    PRIMARY KEY (user_id, representation_id)
);
INSERT INTO public.representation_staff
SELECT DISTINCT user_id, '00000000-0000-4000-8000-000000000001'::uuid
FROM public.user_roles WHERE role IN ('admin', 'secretaire');

CREATE FUNCTION clinic_private.staff_can_access_representation(branch uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
    SELECT public.is_admin() OR EXISTS (
        SELECT 1 FROM public.representation_staff s
        WHERE s.user_id=auth.user_id()::uuid AND s.representation_id=branch
    )
$$;
REVOKE ALL ON FUNCTION clinic_private.staff_can_access_representation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION clinic_private.staff_can_access_representation(uuid) TO authenticated;

DROP SCHEMA IF EXISTS clinic_scope CASCADE;
CREATE SCHEMA clinic_scope;
CREATE FUNCTION clinic_scope.selected() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN current_setting('ciel.representation', true) = 'all' THEN NULL
                ELSE coalesce(nullif(current_setting('ciel.representation', true), ''),
                     '00000000-0000-4000-8000-000000000001')::uuid END
$$;
-- The existing tables keep their grants, triggers and RLS. The application uses
-- updatable views inside a transaction scoped to the selected representation.
DO $$
DECLARE
    resource text;
    resources text[] := ARRAY['clients','animals','appointments','contract_requests','consultations',
        'vaccinations','prescriptions','prescription_items','invoices','invoice_items','payments',
        'cash_entries','products','stock_movements','purchase_orders','purchase_order_items','suppliers',
        'audit_logs','employees','employee_contracts','opening_hours','schedule_exceptions'];
    fk record;
    routine record;
    definition text;
BEGIN
    FOREACH resource IN ARRAY resources LOOP
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN representation_id uuid NOT NULL DEFAULT
            %L::uuid REFERENCES public.representations(id)', resource, '00000000-0000-4000-8000-000000000001');
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN representation_id SET DEFAULT clinic_scope.selected()', resource);
        EXECUTE format('CREATE UNIQUE INDEX ON public.%I (representation_id, id)', resource);
        EXECUTE format('CREATE POLICY staff_representation ON public.%I AS RESTRICTIVE TO authenticated
            USING (NOT public.is_staff() OR clinic_private.staff_can_access_representation(representation_id))
            WITH CHECK (NOT public.is_staff() OR clinic_private.staff_can_access_representation(representation_id))', resource);
        EXECUTE format('CREATE VIEW clinic_scope.%I WITH (security_barrier=true, security_invoker=true) AS
            SELECT * FROM public.%I WHERE representation_id = clinic_scope.selected()
            OR clinic_scope.selected() IS NULL WITH LOCAL CHECK OPTION', resource, resource);
    END LOOP;
    -- A client, animal, product or other referenced record must belong to the same cabinet.
    FOR fk IN SELECT c.conrelid::regclass AS child, c.confrelid::regclass AS parent, a.attname AS col
        FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
        JOIN pg_class p ON p.oid=c.confrelid JOIN pg_class t ON t.oid=c.conrelid
        WHERE c.contype='f' AND cardinality(c.conkey)=1 AND p.relname=ANY(resources)
        AND t.relname=ANY(resources) AND p.relnamespace='public'::regnamespace
        AND t.relnamespace='public'::regnamespace
    LOOP
        EXECUTE format('ALTER TABLE %s ADD FOREIGN KEY (representation_id,%I)
            REFERENCES %s(representation_id,id) DEFERRABLE INITIALLY IMMEDIATE', fk.child,fk.col,fk.parent);
    END LOOP;
    -- These existing business operations use explicit public table names. Run the
    -- same definitions against the scoped views, including inside SECURITY DEFINER.
    FOR routine IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN (
        'get_available_slots','book_public_appointment','create_staff_appointment','create_invoice_document',
        'receive_purchase_order','deletion_impact','delete_client','delete_animal','delete_employee','reset_cash_book')
    LOOP
        definition := pg_get_functiondef(routine.oid);
        FOREACH resource IN ARRAY resources LOOP
            definition := regexp_replace(definition, '(FROM|JOIN|UPDATE|INTO)\s+public\.' || resource || '\M',
                '\1 clinic_scope.' || resource, 'gi');
        END LOOP;
        definition := replace(definition, 'hashtext(_date::text ||', 'hashtext(clinic_scope.selected()::text || _date::text ||');
        definition := replace(definition, 'WHERE scope = ''caisse'';', 'WHERE scope = ''caisse'' AND (SELECT count(*) FROM public.representations)=1;');
        definition := replace(definition, '''cash_last_reset_at'', now()', '''cash_last_reset_at_'' || clinic_scope.selected()::text, now()');
        definition := replace(definition, '''cash_last_reset_by'', coalesce', '''cash_last_reset_by_'' || clinic_scope.selected()::text, coalesce');
        EXECUTE definition;
    END LOOP;
END $$;

CREATE VIEW clinic_scope.profiles WITH (security_invoker=true,security_barrier=true) AS
SELECT p.* FROM public.profiles p WHERE clinic_scope.selected() IS NULL
    OR p.id=auth.user_id()::uuid
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.representation_staff s WHERE s.user_id=p.id AND s.representation_id=clinic_scope.selected())
    OR EXISTS (SELECT 1 FROM clinic_scope.clients c WHERE c.profile_id=p.id)
    OR (SELECT count(*) FROM public.representations)=1;

ALTER TABLE clinic_private.contract_files ADD COLUMN representation_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.representations(id),
    DROP CONSTRAINT contract_files_pkey, ADD PRIMARY KEY (representation_id,path);
ALTER TABLE clinic_private.contract_files ALTER COLUMN representation_id SET DEFAULT clinic_scope.selected();

ALTER TABLE public.opening_hours DROP CONSTRAINT opening_hours_weekday_opens_at_key,
    ADD UNIQUE (representation_id, weekday, opens_at);
ALTER TABLE public.schedule_exceptions DROP CONSTRAINT schedule_exceptions_date_key,
    ADD UNIQUE (representation_id, date);
ALTER TABLE public.suppliers DROP CONSTRAINT suppliers_name_key, ADD UNIQUE (representation_id, name);
GRANT USAGE ON SCHEMA clinic_scope TO ciel_pages;
GRANT SELECT ON public.representations TO ciel_pages;
GRANT SELECT ON clinic_scope.opening_hours TO ciel_pages;

-- In a single-cabinet installation new secretaries retain the original workflow.
CREATE FUNCTION clinic_private.assign_first_representation() RETURNS trigger LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
    IF NEW.role = 'secretaire' AND (SELECT count(*) FROM public.representations)=1 THEN
        INSERT INTO public.representation_staff SELECT NEW.user_id, id FROM public.representations
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER assign_first_representation AFTER INSERT OR UPDATE OF role ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION clinic_private.assign_first_representation();

CREATE FUNCTION clinic_scope.booking_location(requested uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE locations uuid[];
BEGIN
    SELECT array_agg(id) INTO locations FROM (SELECT id FROM public.representations
        WHERE booking_open AND (requested IS NULL OR id=requested) ORDER BY id FOR SHARE) available;
    IF cardinality(locations) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'REPRESENTATION_INDISPONIBLE'; END IF;
    RETURN locations[1];
END $$;
CREATE FUNCTION public.branch_slots(branch uuid, day date)
RETURNS TABLE(slot_time time, remaining integer) LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $$
DECLARE prev text := coalesce(current_setting('ciel.representation', true), '');
BEGIN
    PERFORM set_config('ciel.representation', clinic_scope.booking_location(branch)::text, true);
    RETURN QUERY SELECT * FROM public.get_available_slots(day);
    PERFORM set_config('ciel.representation', prev, true);
END $$;
CREATE FUNCTION public.branch_availability(branch uuid, first_day date, last_day date)
RETURNS TABLE(day date, is_open boolean, total_slots integer, free_slots integer) LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $$
DECLARE prev text := coalesce(current_setting('ciel.representation', true), '');
BEGIN
    PERFORM set_config('ciel.representation', clinic_scope.booking_location(branch)::text, true);
    RETURN QUERY SELECT * FROM public.get_availability_range(first_day,last_day);
    PERFORM set_config('ciel.representation', prev, true);
END $$;
CREATE FUNCTION public.book_at_representation(branch uuid, full_name text, phone text, quartier text,
    animal text, species text, reason text, day date, slot time, emergency boolean, email text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
    prev text := coalesce(current_setting('ciel.representation', true), '');
    created uuid;
BEGIN
    PERFORM set_config('ciel.representation', clinic_scope.booking_location(branch)::text, true);
    created := public.book_public_appointment(full_name,phone,quartier,animal,species,reason,day,slot,emergency,email);
    PERFORM set_config('ciel.representation', prev, true);
    RETURN created;
END $$;
REVOKE ALL ON FUNCTION public.book_at_representation(uuid,text,text,text,text,text,text,date,time,boolean,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.book_at_representation(uuid,text,text,text,text,text,text,date,time,boolean,text) TO ciel_pages;
