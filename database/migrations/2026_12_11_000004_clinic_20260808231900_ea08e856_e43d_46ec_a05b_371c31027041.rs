use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE UNIQUE INDEX IF NOT EXISTS cash_entries_invoice_kind_uidx
  ON public.cash_entries (invoice_id, kind_tag)
  WHERE invoice_id IS NOT NULL;
"###).unprepared().await?;
    Ok(())
}
