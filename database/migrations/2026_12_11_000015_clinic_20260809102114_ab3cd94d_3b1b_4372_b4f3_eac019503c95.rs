use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE OR REPLACE FUNCTION public.invoice_cash_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE paid bigint;
BEGIN
  IF NEW.status = 'annulee' AND COALESCE(OLD.status::text,'') <> 'annulee' THEN
    SELECT COALESCE(sum(amount_xaf), 0) INTO paid FROM public.payments WHERE invoice_id = NEW.id;
    IF paid > 0 AND NOT EXISTS (
      SELECT 1 FROM public.cash_entries WHERE invoice_id = NEW.id AND kind_tag = 'regularisation'
    ) THEN
      INSERT INTO public.cash_entries (entry_date, label, amount_out_xaf, invoice_id, kind_tag, created_by)
      VALUES (current_date, 'Regularisation annulation facture ' || COALESCE(NEW.number,''), paid, NEW.id, 'regularisation', (auth.user_id()::uuid));
    END IF;
  END IF;
  RETURN NEW;
END; $$;
"###).unprepared().await?;
    Ok(())
}
