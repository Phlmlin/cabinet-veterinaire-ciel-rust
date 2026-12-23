use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
ALTER TABLE public.cash_entries ADD COLUMN IF NOT EXISTS notes text;
"###).unprepared().await?;
    Ok(())
}
