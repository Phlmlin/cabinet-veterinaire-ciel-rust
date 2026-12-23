use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
ALTER TABLE public.cash_entries DROP CONSTRAINT IF EXISTS cash_entries_invoice_id_kind_tag_key;
ALTER TABLE public.cash_entries DROP CONSTRAINT IF EXISTS cash_invoice_tag_uidx;
ALTER TABLE public.cash_entries DROP CONSTRAINT IF EXISTS cash_entries_invoice_kind_uidx;
DROP INDEX IF EXISTS public.cash_entries_invoice_id_kind_tag_key;
DROP INDEX IF EXISTS public.cash_invoice_tag_uidx;
DROP INDEX IF EXISTS public.cash_entries_invoice_kind_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_entries_invoice_regul
  ON public.cash_entries(invoice_id, kind_tag)
  WHERE invoice_id IS NOT NULL AND kind_tag <> 'encaissement';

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
    IF NOT EXISTS (SELECT 1 FROM public.cash_entries WHERE payment_id = NEW.id) THEN
      INSERT INTO public.cash_entries (entry_date, label, amount_in_xaf, payment_method, invoice_id, payment_id, kind_tag, created_by)
      VALUES (NEW.paid_on, 'Acompte facture ' || COALESCE(inv.number, '') || COALESCE(' - ' || cname, ''),
              NEW.amount_xaf, 'especes', inv_id, NEW.id, 'encaissement', (auth.user_id()::uuid));
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM public.cash_entries WHERE payment_id = OLD.id;
  END IF;

  RETURN NULL;
END; $$;

-- Rattrapage : ecritures de caisse manquantes pour les versements deja enregistres
INSERT INTO public.cash_entries (entry_date, label, amount_in_xaf, payment_method, invoice_id, payment_id, kind_tag, created_by)
SELECT p.paid_on, 'Acompte facture ' || COALESCE(i.number,'') || COALESCE(' - ' || c.full_name, ''),
       p.amount_xaf, 'especes', i.id, p.id, 'encaissement', p.created_by
FROM public.payments p
JOIN public.invoices i ON i.id = p.invoice_id
LEFT JOIN public.clients c ON c.id = i.client_id
WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries ce WHERE ce.payment_id = p.id);
"###).unprepared().await?;
    Ok(())
}
