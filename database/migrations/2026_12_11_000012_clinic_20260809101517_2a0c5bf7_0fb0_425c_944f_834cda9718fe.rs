use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- 1. Enum value
ALTER TYPE public.invoice_status ADD VALUE IF NOT EXISTS 'partiellement_payee';
"###).unprepared().await?;
    Ok(())
}
