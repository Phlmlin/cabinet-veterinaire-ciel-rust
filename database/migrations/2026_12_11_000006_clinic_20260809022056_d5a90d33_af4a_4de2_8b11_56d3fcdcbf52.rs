use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- ============ 1. COMPTES ACTIFS / INACTIFS ============
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = (auth.user_id()::uuid) AND ur.role = 'admin' AND p.is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = (auth.user_id()::uuid) AND ur.role IN ('admin','secretaire') AND p.is_active
  );
$$;

-- ============ 2. POLICIES user_roles ============
CREATE POLICY roles_admin_insert ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY roles_admin_update ON public.user_roles FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY roles_admin_delete ON public.user_roles FOR DELETE TO authenticated USING (public.is_admin());

GRANT INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;

-- garde-fou dernier administrateur
CREATE OR REPLACE FUNCTION public.guard_last_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE removed_user uuid; remaining int;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role <> 'admin' THEN RETURN OLD; END IF;
    removed_user := OLD.user_id;
  ELSE
    IF OLD.role <> 'admin' OR NEW.role = 'admin' THEN RETURN NEW; END IF;
    removed_user := OLD.user_id;
  END IF;

  SELECT count(*) INTO remaining
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'admin' AND p.is_active AND ur.user_id <> removed_user;

  IF remaining = 0 THEN
    RAISE EXCEPTION 'Impossible de retirer le rôle du dernier administrateur actif';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END; $$;

CREATE TRIGGER trg_guard_last_admin BEFORE UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.guard_last_admin();

-- garde-fou : ne pas désactiver le dernier administrateur actif
CREATE OR REPLACE FUNCTION public.guard_last_admin_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE remaining int;
BEGIN
  IF OLD.is_active AND NOT NEW.is_active THEN
    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id AND role = 'admin') THEN
      SELECT count(*) INTO remaining
      FROM public.user_roles ur JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.role = 'admin' AND p.is_active AND ur.user_id <> NEW.id;
      IF remaining = 0 THEN
        RAISE EXCEPTION 'Impossible de desactiver le dernier administrateur actif';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_guard_last_admin_profile BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_last_admin_profile();

-- l'admin peut modifier les profils du personnel (activation/desactivation)
DROP POLICY IF EXISTS profiles_self_update ON public.profiles;
CREATE POLICY profiles_self_update ON public.profiles FOR UPDATE TO authenticated
USING ((id = (auth.user_id()::uuid)) OR public.is_admin()) WITH CHECK ((id = (auth.user_id()::uuid)) OR public.is_admin());

-- ============ 3. FOURNISSEURS ============
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO CURRENT_USER;

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY suppliers_staff_select ON public.suppliers FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY suppliers_admin_insert ON public.suppliers FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY suppliers_admin_update ON public.suppliers FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY suppliers_admin_delete ON public.suppliers FOR DELETE TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_suppliers_updated_at BEFORE UPDATE ON public.suppliers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- migration des valeurs texte existantes
INSERT INTO public.suppliers (name)
SELECT DISTINCT btrim(supplier) FROM public.products
WHERE supplier IS NOT NULL AND btrim(supplier) <> ''
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.suppliers (name)
SELECT DISTINCT btrim(supplier) FROM public.purchase_orders
WHERE supplier IS NOT NULL AND btrim(supplier) <> ''
ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.products ADD COLUMN supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL;
ALTER TABLE public.purchase_orders ADD COLUMN supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL;

UPDATE public.products p SET supplier_id = s.id FROM public.suppliers s WHERE btrim(p.supplier) = s.name;
UPDATE public.purchase_orders po SET supplier_id = s.id FROM public.suppliers s WHERE btrim(po.supplier) = s.name;

-- ============ 4. JOURNAL DES MODIFICATIONS ============
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_email text,
  action text NOT NULL,
  table_name text NOT NULL,
  record_id uuid,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_created_at_idx ON public.audit_logs (created_at DESC);
CREATE INDEX audit_logs_action_idx ON public.audit_logs (action);

GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO CURRENT_USER;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_admin_select ON public.audit_logs FOR SELECT TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.write_audit(_action text, _table text, _record uuid, _summary jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.audit_logs (actor_id, actor_email, action, table_name, record_id, summary)
  VALUES (
    (auth.user_id()::uuid),
    (SELECT email FROM public.profiles WHERE id = (auth.user_id()::uuid)),
    _action, _table, _record, COALESCE(_summary, '{}'::jsonb)
  );
END; $$;

CREATE OR REPLACE FUNCTION public.audit_invoices()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'payee' THEN
      PERFORM public.write_audit('invoice_paid', 'invoices', NEW.id,
        jsonb_build_object('number', NEW.number, 'total_xaf', NEW.total_xaf, 'payment_method', NEW.payment_method));
    ELSIF NEW.status = 'annulee' THEN
      PERFORM public.write_audit('invoice_cancelled', 'invoices', NEW.id,
        jsonb_build_object('number', NEW.number, 'total_xaf', NEW.total_xaf, 'previous_status', OLD.status));
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_audit_invoices AFTER UPDATE ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.audit_invoices();

CREATE OR REPLACE FUNCTION public.audit_cash_entries()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  r := COALESCE(NEW, OLD);
  PERFORM public.write_audit('cash_' || lower(TG_OP), 'cash_entries', r.id,
    jsonb_build_object('number', r.number, 'label', r.label, 'amount_in_xaf', r.amount_in_xaf, 'amount_out_xaf', r.amount_out_xaf));
  RETURN NULL;
END; $$;

CREATE TRIGGER trg_audit_cash AFTER INSERT OR UPDATE OR DELETE ON public.cash_entries
FOR EACH ROW EXECUTE FUNCTION public.audit_cash_entries();

CREATE OR REPLACE FUNCTION public.audit_purchase_orders()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'recu' AND OLD.status IS DISTINCT FROM 'recu' THEN
    PERFORM public.write_audit('purchase_received', 'purchase_orders', NEW.id,
      jsonb_build_object('number', NEW.number, 'supplier', NEW.supplier, 'total_xaf', NEW.total_xaf));
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_audit_po AFTER UPDATE ON public.purchase_orders
FOR EACH ROW EXECUTE FUNCTION public.audit_purchase_orders();

CREATE OR REPLACE FUNCTION public.audit_user_roles()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  r := COALESCE(NEW, OLD);
  PERFORM public.write_audit('role_' || lower(TG_OP), 'user_roles', r.user_id,
    jsonb_build_object('user_id', r.user_id, 'old_role', CASE WHEN OLD IS NULL THEN NULL ELSE OLD.role END,
                       'new_role', CASE WHEN NEW IS NULL THEN NULL ELSE NEW.role END));
  RETURN NULL;
END; $$;

CREATE TRIGGER trg_audit_roles AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.audit_user_roles();

CREATE OR REPLACE FUNCTION public.audit_deletions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'products' THEN
    PERFORM public.write_audit('product_deleted', 'products', OLD.id,
      jsonb_build_object('product_no', OLD.product_no, 'name', OLD.name, 'quantity', OLD.quantity));
  ELSE
    PERFORM public.write_audit('client_deleted', 'clients', OLD.id,
      jsonb_build_object('full_name', OLD.full_name, 'phone', OLD.phone));
  END IF;
  RETURN OLD;
END; $$;

CREATE TRIGGER trg_audit_product_delete AFTER DELETE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.audit_deletions();

CREATE TRIGGER trg_audit_client_delete AFTER DELETE ON public.clients
FOR EACH ROW EXECUTE FUNCTION public.audit_deletions();

-- ============ 5. ORDONNANCES ============
ALTER TABLE public.prescriptions ALTER COLUMN content DROP NOT NULL;
ALTER TABLE public.prescriptions ALTER COLUMN content SET DEFAULT '';
ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id);
ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS prescribed_on date NOT NULL DEFAULT CURRENT_DATE;

CREATE TABLE public.prescription_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id uuid NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  medication text NOT NULL,
  dosage text,
  duration text,
  quantity numeric NOT NULL DEFAULT 1,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.prescription_items TO authenticated;
GRANT ALL ON public.prescription_items TO CURRENT_USER;

ALTER TABLE public.prescription_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY presc_item_staff_all ON public.prescription_items FOR ALL TO authenticated
USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY presc_item_own_select ON public.prescription_items FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.prescriptions pr
  JOIN public.animals a ON a.id = pr.animal_id
  JOIN public.clients c ON c.id = a.client_id
  WHERE pr.id = prescription_items.prescription_id AND pr.validated AND c.profile_id = (auth.user_id()::uuid)
));
"###).unprepared().await?;
    Ok(())
}
