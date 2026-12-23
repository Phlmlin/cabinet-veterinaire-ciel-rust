use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DROP INDEX IF EXISTS public.cash_entries_invoice_kind_uidx;
CREATE UNIQUE INDEX cash_entries_invoice_kind_uidx
  ON public.cash_entries (invoice_id, kind_tag);
"###).unprepared().await?;
    Ok(())
}
