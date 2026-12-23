use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- Payments table
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  amount_xaf bigint NOT NULL CHECK (amount_xaf > 0),
  paid_on date NOT NULL DEFAULT current_date,
  notes text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_payments_invoice ON public.payments(invoice_id);

GRANT SELECT, INSERT, DELETE ON public.payments TO authenticated;
GRANT ALL ON public.payments TO CURRENT_USER;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read payments" ON public.payments FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY "Staff insert payments" ON public.payments FOR INSERT TO authenticated WITH CHECK (public.is_staff());
CREATE POLICY "Admin delete payments" ON public.payments FOR DELETE TO authenticated USING (public.is_admin());

-- Link cash entries to a specific payment (guards against duplicates)
ALTER TABLE public.cash_entries ADD COLUMN payment_id uuid REFERENCES public.payments(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX uq_cash_entries_payment ON public.cash_entries(payment_id) WHERE payment_id IS NOT NULL;

-- Guard: total payments must never exceed invoice total
CREATE OR REPLACE FUNCTION public.guard_payment_total()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.invoices; paid bigint;
BEGIN
  SELECT * INTO inv FROM public.invoices WHERE id = NEW.invoice_id FOR UPDATE;
  IF inv.id IS NULL THEN RAISE EXCEPTION 'Facture introuvable'; END IF;
  IF inv.kind = 'proforma' THEN RAISE EXCEPTION 'Une proforma ne peut pas etre encaissee'; END IF;
  IF inv.status = 'annulee' THEN RAISE EXCEPTION 'Facture annulee : versement impossible'; END IF;
  SELECT COALESCE(sum(amount_xaf), 0) INTO paid FROM public.payments WHERE invoice_id = NEW.invoice_id;
  IF paid + NEW.amount_xaf > inv.total_xaf THEN
    RAISE EXCEPTION 'Le versement depasse le reste a payer (reste: % FCFA)', inv.total_xaf - paid;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_guard_payment_total BEFORE INSERT ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.guard_payment_total();

-- Derived invoice status + cash entry per payment
CREATE OR REPLACE FUNCTION public.sync_invoice_from_payments()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
        inv public.invoices; paid bigint; new_status public.invoice_status; cname text;
BEGIN
  SELECT * INTO inv FROM public.invoices WHERE id = inv_id;
  IF inv.id IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(sum(amount_xaf), 0) INTO paid FROM public.payments WHERE invoice_id = inv_id;

  IF inv.status <> 'annulee' THEN
    new_status := CASE
      WHEN paid <= 0 THEN 'emise'::public.invoice_status
      WHEN paid >= inv.total_xaf THEN 'payee'::public.invoice_status
      ELSE 'partiellement_payee'::public.invoice_status END;
    IF new_status IS DISTINCT FROM inv.status THEN
      UPDATE public.invoices
      SET status = new_status,
          paid_at = CASE WHEN new_status = 'payee' THEN COALESCE(inv.paid_at, now()) ELSE NULL END,
          payment_method = CASE WHEN paid > 0 THEN 'especes'::public.payment_method ELSE inv.payment_method END
      WHERE id = inv_id;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT full_name INTO cname FROM public.clients WHERE id = inv.client_id;
    INSERT INTO public.cash_entries (entry_date, label, amount_in_xaf, payment_method, invoice_id, payment_id, kind_tag, created_by)
    VALUES (NEW.paid_on, 'Acompte facture ' || COALESCE(inv.number, '') || COALESCE(' - ' || cname, ''),
            NEW.amount_xaf, 'especes', inv_id, NEW.id, 'encaissement', (auth.user_id()::uuid))
    ON CONFLICT DO NOTHING;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM public.cash_entries WHERE payment_id = OLD.id;
  END IF;

  RETURN NULL;
END; $$;

CREATE TRIGGER trg_sync_invoice_payments AFTER INSERT OR DELETE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.sync_invoice_from_payments();

-- Cancellation now refunds what was actually collected
CREATE OR REPLACE FUNCTION public.invoice_cash_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE paid bigint;
BEGIN
  IF NEW.status = 'annulee' AND COALESCE(OLD.status::text,'') <> 'annulee' THEN
    SELECT COALESCE(sum(amount_xaf), 0) INTO paid FROM public.payments WHERE invoice_id = NEW.id;
    IF paid > 0 THEN
      INSERT INTO public.cash_entries (entry_date, label, amount_out_xaf, invoice_id, kind_tag, created_by)
      VALUES (current_date, 'Regularisation annulation facture ' || COALESCE(NEW.number,''), paid, NEW.id, 'regularisation', (auth.user_id()::uuid))
      ON CONFLICT (invoice_id, kind_tag) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END; $$;

-- Backfill: one payment per already-paid invoice, reusing existing cash entries
ALTER TABLE public.payments DISABLE TRIGGER trg_sync_invoice_payments;
ALTER TABLE public.payments DISABLE TRIGGER trg_guard_payment_total;

INSERT INTO public.payments (invoice_id, amount_xaf, paid_on, notes, created_by)
SELECT i.id, i.total_xaf, COALESCE(i.paid_at::date, i.issue_date), 'Reprise historique', i.created_by
FROM public.invoices i
WHERE i.status = 'payee' AND i.total_xaf > 0
  AND NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.invoice_id = i.id);

UPDATE public.cash_entries ce
SET payment_id = p.id
FROM public.payments p
WHERE ce.invoice_id = p.invoice_id AND ce.kind_tag = 'encaissement' AND ce.payment_id IS NULL;

INSERT INTO public.cash_entries (entry_date, label, amount_in_xaf, payment_method, invoice_id, payment_id, kind_tag, created_by)
SELECT p.paid_on, 'Acompte facture ' || COALESCE(i.number,'') || COALESCE(' - ' || c.full_name, ''),
       p.amount_xaf, 'especes', i.id, p.id, 'encaissement', p.created_by
FROM public.payments p
JOIN public.invoices i ON i.id = p.invoice_id
LEFT JOIN public.clients c ON c.id = i.client_id
WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries ce WHERE ce.payment_id = p.id);

ALTER TABLE public.payments ENABLE TRIGGER trg_sync_invoice_payments;
ALTER TABLE public.payments ENABLE TRIGGER trg_guard_payment_total;
"###).unprepared().await?;
    Ok(())
}
