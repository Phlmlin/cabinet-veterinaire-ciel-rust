use app::models::{Client, Invoice, InvoiceKind, Payment, User};
use app::seeders;
use laravel::db;
use laravel::model::{create, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn schema_contains_expected_tables_views_and_enums(_app: Application) -> laravel::Result<()> {
    let tables: Vec<String> = db::query!(
        "SELECT table_schema || '.' || table_name AS full_name
         FROM information_schema.tables
         WHERE table_type = 'BASE TABLE'
           AND table_schema IN ('public', 'clinic_private')
         ORDER BY full_name"
    )
    .select()
    .await?
    .into_iter()
    .map(|row| row.try_get::<String>("full_name"))
    .collect::<Result<Vec<_>, _>>()?;

    for expected in [
        "clinic_private.bootstrap_admin",
        "clinic_private.contract_files",
        "public.animals",
        "public.appointments",
        "public.audit_logs",
        "public.cash_entries",
        "public.clients",
        "public.consultations",
        "public.contract_requests",
        "public.counters",
        "public.employee_contracts",
        "public.employees",
        "public.invoice_items",
        "public.invoices",
        "public.opening_hours",
        "public.payments",
        "public.prescription_items",
        "public.prescriptions",
        "public.products",
        "public.profiles",
        "public.purchase_order_items",
        "public.purchase_orders",
        "public.schedule_exceptions",
        "public.sessions",
        "public.settings",
        "public.stock_movements",
        "public.suppliers",
        "public.user_roles",
        "public.users",
        "public.vaccinations",
    ] {
        assert!(
            tables.iter().any(|t| t == expected),
            "missing table {expected}, found: {tables:?}"
        );
    }

    let view_exists = db::query!(
        "SELECT EXISTS (
            SELECT 1 FROM information_schema.views
            WHERE table_schema = 'public' AND table_name = 'client_consultations'
         ) AS ok"
    )
    .scalar::<bool>()
    .await?;
    assert_eq!(view_exists, Some(true));

    let enums: Vec<String> = db::query!(
        "SELECT t.typname::text AS name
         FROM pg_type t
         JOIN pg_namespace n ON n.oid = t.typnamespace
         WHERE n.nspname = 'public' AND t.typtype = 'e'
         ORDER BY t.typname"
    )
    .select()
    .await?
    .into_iter()
    .map(|row| row.try_get::<String>("name"))
    .collect::<Result<Vec<_>, _>>()?;

    for expected_enum in [
        "app_role",
        "appointment_status",
        "contract_type",
        "employee_status",
        "employment_contract_type",
        "invoice_kind",
        "invoice_status",
        "movement_kind",
        "payment_method",
        "po_status",
    ] {
        assert!(
            enums.iter().any(|e| e == expected_enum),
            "missing enum {expected_enum}, found: {enums:?}"
        );
    }

    Ok(())
}

#[laravel::test]
async fn seeders_are_idempotent_and_populate_defaults(_app: Application) -> laravel::Result<()> {
    seeders::database().await?;
    seeders::database().await?;

    let hours_count = db::query!("SELECT count(*) FROM public.opening_hours")
        .scalar::<i64>()
        .await?;
    assert_eq!(hours_count, Some(7));

    let settings_count = db::query!(
        "SELECT count(*) FROM public.settings
         WHERE key IN ('clinic_name', 'clinic_city', 'clinic_phone', 'clinic_vet')"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(settings_count, Some(4));

    let bootstrap_count = db::query!("SELECT count(*) FROM clinic_private.bootstrap_admin")
        .scalar::<i64>()
        .await?;
    assert_eq!(bootstrap_count, Some(1));

    Ok(())
}

#[laravel::test]
async fn triggers_enforce_numbering_proforma_payment_and_delete_guards(
    _app: Application,
) -> laravel::Result<()> {
    let mut client = Client::factory()
        .state(|c, _| c.full_name("Moussa Ndong").phone("+241 07 71 72 909"))
        .create()
        .await?;

    let cid = client.id;
    let facture = Invoice::factory()
        .state(move |i, _| i.client_id(Some(cid)).kind(InvoiceKind::Facture))
        .create()
        .await?;
    let reloaded_facture = Invoice::find_or_fail(facture.id).await?;
    assert!(
        reloaded_facture
            .number
            .as_deref()
            .is_some_and(|n| n.starts_with("FAC-"))
    );
    assert_eq!(reloaded_facture.client_label.as_deref(), Some("Moussa Ndong"));

    let proforma = Invoice::factory()
        .state(move |i, _| i.client_id(Some(cid)).kind(InvoiceKind::Proforma))
        .create()
        .await?;
    let reloaded_proforma = Invoice::find_or_fail(proforma.id).await?;
    assert!(
        reloaded_proforma
            .number
            .as_deref()
            .is_some_and(|n| n.starts_with("PRO-"))
    );

    let proforma_payment = create!(Payment {
        invoice_id: proforma.id,
        amount_xaf: 5000,
    })
    .await;
    assert!(
        proforma_payment.is_err(),
        "proforma invoices must reject payments"
    );

    update!(client { notes: Some("Client prioritaire") }).await?;
    let audit_count = db::query!(
        "SELECT count(*) FROM public.audit_logs
         WHERE table_name = 'clients' AND record_id = {cid}"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(audit_count, Some(1));

    // Deleting a client sets invoices.client_id to NULL while preserving the invoice snapshot.
    db::query!("DELETE FROM public.clients WHERE id = {cid}")
        .delete()
        .await?;
    let after_delete = Invoice::find_or_fail(facture.id).await?;
    assert_eq!(after_delete.client_id, None);
    assert_eq!(after_delete.client_label.as_deref(), Some("Moussa Ndong"));
    assert_eq!(after_delete.client_phone.as_deref(), Some("+241 07 71 72 909"));

    Ok(())
}

#[laravel::test]
async fn last_active_admin_cannot_be_removed_or_deactivated(
    _app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let admin_id = admin.id;

    let drop_role = db::query!("DELETE FROM public.user_roles WHERE user_id = {admin_id}")
        .delete()
        .await;
    assert!(drop_role.is_err());

    let deactivate = db::query!("UPDATE public.profiles SET is_active = false WHERE id = {admin_id}")
        .update()
        .await;
    assert!(deactivate.is_err());

    let second_admin = User::factory().admin().create().await?;
    let second_id = second_admin.id;
    db::query!("UPDATE public.profiles SET is_active = false WHERE id = {second_id}")
        .update()
        .await?;
    let remaining = db::query!(
        "SELECT count(*) FROM public.user_roles ur
         JOIN public.profiles p ON p.id = ur.user_id
         WHERE ur.role = 'admin' AND p.is_active = true"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(remaining, Some(1));

    let fresh_client = create!(Client {
        full_name: "Client Sans Historique",
        phone: "+241 06 11 22 33",
    })
    .await?;
    assert!(!fresh_client.is_demo);

    Ok(())
}
