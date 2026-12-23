use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
UPDATE public.contract_requests SET status = 'nouvelle' WHERE status IN ('nouveau','new');
UPDATE public.contract_requests SET status = 'acceptee' WHERE status = 'traitee';
ALTER TABLE public.contract_requests ALTER COLUMN status SET DEFAULT 'nouvelle';
ALTER TABLE public.contract_requests DROP CONSTRAINT IF EXISTS contract_requests_status_check;
ALTER TABLE public.contract_requests ADD CONSTRAINT contract_requests_status_check CHECK (status IN ('nouvelle','en_cours','acceptee','refusee'));

CREATE POLICY po_staff_select ON public.purchase_orders FOR SELECT TO authenticated USING (public.is_staff());
CREATE POLICY poitem_staff_select ON public.purchase_order_items FOR SELECT TO authenticated USING (public.is_staff());
"###).unprepared().await?;
    Ok(())
}
