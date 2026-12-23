use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- SETTINGS
CREATE TABLE public.settings (
  key text PRIMARY KEY,
  value text
);
GRANT SELECT ON public.settings TO authenticated, anonymous;
GRANT ALL ON public.settings TO CURRENT_USER;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings_read_all" ON public.settings FOR SELECT USING (true);
CREATE POLICY "settings_admin_write" ON public.settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- INVOICES
CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text UNIQUE,
  kind public.invoice_kind NOT NULL DEFAULT 'facture',
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  animal_id uuid REFERENCES public.animals(id) ON DELETE SET NULL,
  contract_type public.contract_type NOT NULL DEFAULT 'aucun',
  issue_date date NOT NULL DEFAULT current_date,
  status public.invoice_status NOT NULL DEFAULT 'emise',
  payment_method public.payment_method,
  paid_at timestamptz,
  total_xaf bigint NOT NULL DEFAULT 0,
  notes text,
  converted_to uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO CURRENT_USER;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv_staff_all" ON public.invoices FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "inv_own_select" ON public.invoices FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = invoices.client_id AND c.profile_id = (auth.user_id()::uuid)));

CREATE TABLE public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  label text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1,
  unit_price_xaf bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_items TO authenticated;
GRANT ALL ON public.invoice_items TO CURRENT_USER;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invitem_staff_all" ON public.invoice_items FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "invitem_own_select" ON public.invoice_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.invoices i JOIN public.clients c ON c.id=i.client_id WHERE i.id = invoice_items.invoice_id AND c.profile_id = (auth.user_id()::uuid)));

CREATE OR REPLACE FUNCTION public.set_invoice_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE y text := to_char(COALESCE(NEW.issue_date, current_date), 'YYYY');
BEGIN
  IF NEW.number IS NULL THEN
    IF NEW.kind = 'proforma' THEN
      NEW.number := 'PRO-' || y || '-' || lpad(public.next_counter('proforma_' || y)::text, 6, '0');
    ELSE
      NEW.number := 'FAC-' || y || '-' || lpad(public.next_counter('facture_' || y)::text, 6, '0');
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_invoice_number BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.set_invoice_number();

CREATE OR REPLACE FUNCTION public.recalc_invoice_total()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
BEGIN
  UPDATE public.invoices SET total_xaf = COALESCE((
    SELECT round(sum(quantity * unit_price_xaf)) FROM public.invoice_items WHERE invoice_id = inv
  ), 0) WHERE id = inv;
  RETURN NULL;
END; $$;
CREATE TRIGGER trg_invoice_total AFTER INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.recalc_invoice_total();

CREATE OR REPLACE FUNCTION public.guard_proforma_payment()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.kind = 'proforma' AND NEW.status = 'payee' THEN
    RAISE EXCEPTION 'Une proforma ne peut pas etre encaissee';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_guard_proforma BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_proforma_payment();

-- CASH
CREATE TABLE public.cash_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text UNIQUE,
  entry_date date NOT NULL DEFAULT current_date,
  label text NOT NULL,
  amount_in_xaf bigint NOT NULL DEFAULT 0,
  amount_out_xaf bigint NOT NULL DEFAULT 0,
  payment_method public.payment_method,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  purchase_order_id uuid,
  kind_tag text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cash_invoice_tag_uidx ON public.cash_entries (invoice_id, kind_tag) WHERE invoice_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cash_entries TO authenticated;
GRANT ALL ON public.cash_entries TO CURRENT_USER;
ALTER TABLE public.cash_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cash_staff_select" ON public.cash_entries FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY "cash_staff_insert" ON public.cash_entries FOR INSERT TO authenticated WITH CHECK (public.is_staff());
CREATE POLICY "cash_staff_update" ON public.cash_entries FOR UPDATE TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "cash_admin_delete" ON public.cash_entries FOR DELETE TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.set_cash_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.number IS NULL THEN
    NEW.number := 'CAI-' || lpad(public.next_counter('caisse')::text, 6, '0');
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_cash_number BEFORE INSERT ON public.cash_entries FOR EACH ROW EXECUTE FUNCTION public.set_cash_number();

CREATE OR REPLACE FUNCTION public.invoice_cash_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'payee' AND COALESCE(OLD.status::text,'') <> 'payee' AND NEW.kind = 'facture' THEN
    INSERT INTO public.cash_entries (entry_date, label, amount_in_xaf, payment_method, invoice_id, kind_tag, created_by)
    VALUES (current_date, 'Encaissement facture ' || NEW.number, NEW.total_xaf, NEW.payment_method, NEW.id, 'encaissement', (auth.user_id()::uuid))
    ON CONFLICT (invoice_id, kind_tag) DO NOTHING;
  END IF;
  IF NEW.status = 'annulee' AND COALESCE(OLD.status::text,'') = 'payee' THEN
    INSERT INTO public.cash_entries (entry_date, label, amount_out_xaf, invoice_id, kind_tag, created_by)
    VALUES (current_date, 'Regularisation annulation facture ' || NEW.number, NEW.total_xaf, NEW.id, 'regularisation', (auth.user_id()::uuid))
    ON CONFLICT (invoice_id, kind_tag) DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_invoice_cash AFTER UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.invoice_cash_sync();

-- PRODUCTS
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_no text UNIQUE,
  name text NOT NULL,
  laboratory text,
  molecule text,
  type text,
  unit text NOT NULL DEFAULT 'unite',
  quantity numeric(12,2) NOT NULL DEFAULT 0,
  threshold numeric(12,2) NOT NULL DEFAULT 0,
  purchase_price_xaf bigint NOT NULL DEFAULT 0,
  sale_price_xaf bigint NOT NULL DEFAULT 0,
  supplier text,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO CURRENT_USER;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "prod_staff_all" ON public.products FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE OR REPLACE FUNCTION public.set_product_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.product_no IS NULL THEN
    NEW.product_no := 'PRD-' || lpad(public.next_counter('produit')::text, 5, '0');
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_product_no BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_product_no();

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  kind public.movement_kind NOT NULL,
  quantity numeric(12,2) NOT NULL,
  reason text,
  purchase_order_id uuid,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO CURRENT_USER;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mov_staff_all" ON public.stock_movements FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.products
  SET quantity = quantity + CASE WHEN NEW.kind = 'entree' THEN NEW.quantity ELSE -NEW.quantity END
  WHERE id = NEW.product_id;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_apply_movement AFTER INSERT ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

-- PURCHASE ORDERS
CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text UNIQUE,
  order_date date NOT NULL DEFAULT current_date,
  supplier text NOT NULL,
  status public.po_status NOT NULL DEFAULT 'a_commander',
  total_xaf bigint NOT NULL DEFAULT 0,
  received_at timestamptz,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_orders TO authenticated;
GRANT ALL ON public.purchase_orders TO CURRENT_USER;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "po_admin_all" ON public.purchase_orders FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  label text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  unit_price_xaf bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_order_items TO authenticated;
GRANT ALL ON public.purchase_order_items TO CURRENT_USER;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "poitem_admin_all" ON public.purchase_order_items FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.set_po_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE y text := to_char(COALESCE(NEW.order_date, current_date), 'YYYY');
BEGIN
  IF NEW.number IS NULL THEN
    NEW.number := 'BC-' || y || '-' || lpad(public.next_counter('bon_commande_' || y)::text, 5, '0');
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_po_number BEFORE INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.set_po_number();

CREATE OR REPLACE FUNCTION public.recalc_po_total()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE po uuid := COALESCE(NEW.purchase_order_id, OLD.purchase_order_id);
BEGIN
  UPDATE public.purchase_orders SET total_xaf = COALESCE((
    SELECT round(sum(quantity * unit_price_xaf)) FROM public.purchase_order_items WHERE purchase_order_id = po
  ), 0) WHERE id = po;
  RETURN NULL;
END; $$;
CREATE TRIGGER trg_po_total AFTER INSERT OR UPDATE OR DELETE ON public.purchase_order_items
  FOR EACH ROW EXECUTE FUNCTION public.recalc_po_total();

CREATE OR REPLACE FUNCTION public.receive_purchase_order(_po_id uuid)
RETURNS public.purchase_orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE po public.purchase_orders; it record;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acces refuse'; END IF;
  SELECT * INTO po FROM public.purchase_orders WHERE id = _po_id FOR UPDATE;
  IF po.id IS NULL THEN RAISE EXCEPTION 'Bon de commande introuvable'; END IF;
  IF po.status = 'recu' THEN RAISE EXCEPTION 'Bon de commande deja receptionne'; END IF;
  FOR it IN SELECT * FROM public.purchase_order_items WHERE purchase_order_id = _po_id LOOP
    IF it.product_id IS NOT NULL THEN
      INSERT INTO public.stock_movements (product_id, kind, quantity, reason, purchase_order_id, created_by)
      VALUES (it.product_id, 'entree', it.quantity, 'Reception ' || po.number, _po_id, (auth.user_id()::uuid));
    END IF;
  END LOOP;
  UPDATE public.purchase_orders SET status = 'recu', received_at = now() WHERE id = _po_id RETURNING * INTO po;
  INSERT INTO public.cash_entries (entry_date, label, amount_out_xaf, purchase_order_id, kind_tag, created_by)
  VALUES (current_date, 'Achat fournisseur ' || po.number || ' - ' || po.supplier, po.total_xaf, _po_id, 'achat', (auth.user_id()::uuid));
  RETURN po;
END; $$;
REVOKE EXECUTE ON FUNCTION public.receive_purchase_order(uuid) FROM anonymous;
REVOKE EXECUTE ON FUNCTION public.next_counter(text) FROM anonymous, authenticated;

INSERT INTO public.settings(key, value) VALUES
 ('clinic_name','Cabinet vétérinaire Ciel'),
 ('clinic_city','Owendo, Gabon'),
 ('clinic_phone','+241 77 00 00 00'),
 ('clinic_email','contact@cabinetciel.ga'),
 ('demo_mode','true');
"###).unprepared().await?;
    Ok(())
}
