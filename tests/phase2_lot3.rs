use app::models::{Client, Invoice, Product, User};
use laravel::db;
use laravel::str::Uuid;
use laravel::testing::prelude::*;

#[laravel::test]
async fn invoicing_partial_payments_conversion_cancellation_and_stock_rollback(
    app: Application,
) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;
    let client = Client::factory().create().await?;

    // 1. Proforma : encaissement interdit puis conversion en facture.
    let proforma_res = app
        .post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "proforma",
            "client_id": client.id,
            "items": [{ "label": "Chirurgie", "quantity": 1, "unit_price_xaf": 25_000 }]
        }))
        .await;
    proforma_res.assert_created();
    let pro_id: Uuid = serde_json::from_value(proforma_res.json()["id"].clone()).unwrap();
    let pro = Invoice::find_or_fail(pro_id).await?;
    assert!(pro.number.as_deref().is_some_and(|n| n.starts_with("PRO-")));

    app.post(format!("/factures/{pro_id}/payments"))
        .acting_as(&secretary)
        .json(json!({ "amount_xaf": 5000 }))
        .await
        .assert_invalid(&["amount_xaf"]);

    let conv_res = app
        .post(format!("/factures/{pro_id}/convert"))
        .acting_as(&secretary)
        .json(json!({}))
        .await;
    conv_res.assert_created();
    let converted_id: Uuid = serde_json::from_value(conv_res.json()["id"].clone()).unwrap();
    let pro_after = Invoice::find_or_fail(pro_id).await?;
    assert_eq!(pro_after.converted_to, Some(converted_id));
    assert_eq!(pro_after.status, app::models::InvoiceStatus::Convertie);

    // 2. Facture à 10 000 FCFA avec 4 000 à l'émission -> partiellement payée, puis solde 6 000 -> payée.
    let inv_res = app
        .post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "facture",
            "client_id": client.id,
            "payment_amount": 4000,
            "items": [{ "label": "Consultation + vaccin", "quantity": 1, "unit_price_xaf": 10_000 }]
        }))
        .await;
    inv_res.assert_created();
    let inv_id: Uuid = serde_json::from_value(inv_res.json()["id"].clone()).unwrap();

    let inv = Invoice::find_or_fail(inv_id).await?;
    assert_eq!(inv.total_xaf, 10_000);
    assert_eq!(inv.status, app::models::InvoiceStatus::PartiellementPayee);

    // Dépassement refusé.
    app.post(format!("/factures/{inv_id}/payments"))
        .acting_as(&secretary)
        .json(json!({ "amount_xaf": 6001 }))
        .await
        .assert_invalid(&["amount_xaf"]);

    // Solde exact de 6 000 FCFA -> status = payee et caisse totale = 10 000 FCFA.
    app.post(format!("/factures/{inv_id}/payments"))
        .acting_as(&secretary)
        .json(json!({ "amount_xaf": 6000 }))
        .await
        .assert_created();

    let inv_paid = Invoice::find_or_fail(inv_id).await?;
    assert_eq!(inv_paid.status, app::models::InvoiceStatus::Payee);
    let cash_in_for_inv = db::query!(
        "SELECT COALESCE(sum(amount_in_xaf), 0)::bigint FROM public.cash_entries WHERE invoice_id = {inv_id}"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(cash_in_for_inv, Some(10_000));

    // 3. Secrétaire ne peut pas annuler une facture ; admin annule et crée une régularisation de sortie.
    app.post(format!("/factures/{inv_id}/cancel"))
        .acting_as(&secretary)
        .json(json!({}))
        .await
        .assert_forbidden();

    app.post(format!("/factures/{inv_id}/cancel"))
        .acting_as(&admin)
        .json(json!({}))
        .await
        .assert_ok();

    let inv_cancelled = Invoice::find_or_fail(inv_id).await?;
    assert_eq!(inv_cancelled.status, app::models::InvoiceStatus::Annulee);
    let net_inv_cash = db::query!(
        "SELECT COALESCE(sum(amount_in_xaf - amount_out_xaf), 0)::bigint FROM public.cash_entries WHERE invoice_id = {inv_id}"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(net_inv_cash, Some(0));

    // 4. Rollback complet si un produit facturé manque de stock.
    let prod = laravel::model::create!(Product {
        name: "Sérum",
        unit: "flacon",
        sale_price_xaf: 3000,
    })
    .await?;
    let before_count = db::query!("SELECT count(*) FROM public.invoices")
        .scalar::<i64>()
        .await?;

    app.post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "facture",
            "client_id": client.id,
            "payment_amount": 3000,
            "items": [{
                "label": "Sérum",
                "quantity": 2,
                "unit_price_xaf": 3000,
                "product_id": prod.id
            }]
        }))
        .await
        .assert_invalid(&["items"]);

    let after_count = db::query!("SELECT count(*) FROM public.invoices")
        .scalar::<i64>()
        .await?;
    assert_eq!(after_count, before_count);

    Ok(())
}

#[laravel::test]
async fn cash_book_manual_entries_adjustment_delete_guard_and_reset(
    app: Application,
) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;
    let client = Client::factory().create().await?;

    // Écriture liée à une facture (non supprimable manuellement).
    let inv_res = app
        .post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "facture",
            "client_id": client.id,
            "payment_amount": 5000,
            "items": [{ "label": "Consultation", "quantity": 1, "unit_price_xaf": 5000 }]
        }))
        .await;
    inv_res.assert_created();
    let inv_id: Uuid = serde_json::from_value(inv_res.json()["id"].clone()).unwrap();
    let auto_entry_id = db::query!("SELECT id FROM public.cash_entries WHERE invoice_id = {inv_id}")
        .scalar::<Uuid>()
        .await?
        .expect("auto cash entry");

    app.delete(format!("/caisse/{auto_entry_id}"))
        .acting_as(&admin)
        .await
        .assert_invalid(&["entry"]);

    // Entrée et sortie manuelles + ajustement.
    let manual_in = app
        .post("/caisse")
        .acting_as(&secretary)
        .json(json!({
            "direction": "in",
            "label": "Fonds de caisse",
            "amount_xaf": 2000,
            "kind_tag": "solde_initial"
        }))
        .await;
    manual_in.assert_created();
    let manual_in_id: Uuid = serde_json::from_value(manual_in.json()["id"].clone()).unwrap();

    app.post("/caisse")
        .acting_as(&secretary)
        .json(json!({
            "direction": "out",
            "label": "Achat fournitures",
            "amount_xaf": 1500
        }))
        .await
        .assert_created();

    // Solde théorique = 5000 + 2000 - 1500 = 5500 -> ajustement vers 6000 ajoute +500.
    app.post("/caisse/adjust")
        .acting_as(&secretary)
        .json(json!({
            "counted_xaf": 6000,
            "reason": "Comptage fin de journée"
        }))
        .await
        .assert_created()
        .assert_json_path("diff", 500);

    // Filtrage sur /caisse.
    app.get("/caisse?kind_tag=ajustement")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .has_count("entries", 1)
        .equals("theoreticalBalance", 6000);

    // Admin peut supprimer l'entrée manuelle.
    app.delete(format!("/caisse/{manual_in_id}"))
        .header("accept", "application/json")
        .acting_as(&admin)
        .await
        .assert_ok();

    // Secrétaire ne peut pas réinitialiser la caisse ; admin réinitialise avec motif + confirmation.
    app.post("/caisse/reset")
        .acting_as(&secretary)
        .json(json!({ "reason": "Clôture", "confirm": "REINITIALISER" }))
        .await
        .assert_forbidden();

    app.post("/caisse/reset")
        .acting_as(&admin)
        .json(json!({ "reason": "Clôture annuelle", "confirm": "NON" }))
        .await
        .assert_invalid(&["confirm"]);

    app.post("/caisse/reset")
        .acting_as(&admin)
        .json(json!({ "reason": "Clôture annuelle", "confirm": "REINITIALISER" }))
        .await
        .assert_ok();

    assert_eq!(
        db::query!("SELECT count(*) FROM public.cash_entries")
            .scalar::<i64>()
            .await?,
        Some(0)
    );

    Ok(())
}

#[laravel::test]
async fn stock_movements_and_purchase_order_single_reception_accounting(
    app: Application,
) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;

    // Admin crée fournisseur et produit.
    let sup_res = app
        .post("/achats/suppliers")
        .acting_as(&admin)
        .json(json!({ "name": "MedVet Gabon", "phone": "+241 07 71 72 909" }))
        .await;
    sup_res.assert_created();
    let sup_id: Uuid = serde_json::from_value(sup_res.json()["id"].clone()).unwrap();

    let prod_res = app
        .post("/stock/products")
        .acting_as(&admin)
        .json(json!({
            "name": "Amoxicilline 500",
            "unit": "boîte",
            "quantity": 0,
            "threshold": 5,
            "purchase_price_xaf": 1200,
            "sale_price_xaf": 2000,
            "supplier_id": sup_id
        }))
        .await;
    prod_res.assert_created();
    let prod_id: Uuid = serde_json::from_value(prod_res.json()["id"].clone()).unwrap();

    // Prix d'achat masqué pour la secrétaire sur /stock et /achats.
    app.get("/stock")
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .equals("products.0.purchase_price_xaf", serde_json::Value::Null);
    app.get("/stock")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .equals("products.0.purchase_price_xaf", 1200);

    // Sortie supérieure au stock disponible refusée ; entrée +1 autorisée pour le personnel.
    app.post("/stock/movements")
        .acting_as(&secretary)
        .json(json!({
            "product_id": prod_id,
            "kind": "sortie",
            "quantity": 1,
            "reason": "Test stock négatif"
        }))
        .await
        .assert_invalid(&["quantity"]);

    app.post("/stock/movements")
        .acting_as(&secretary)
        .json(json!({
            "product_id": prod_id,
            "kind": "entree",
            "quantity": 1,
            "reason": "Inventaire initial"
        }))
        .await
        .assert_created();

    // Secrétaire ne peut ni créer ni réceptionner un bon de commande.
    app.post("/achats/orders")
        .acting_as(&secretary)
        .json(json!({
            "supplier_id": sup_id,
            "items": [{ "product_id": prod_id, "label": "Amoxicilline 500", "quantity": 3, "unit_price_xaf": 1200 }]
        }))
        .await
        .assert_forbidden();

    // Admin crée un bon de 3 articles à 1 200 FCFA -> total 3 600 FCFA.
    let po_res = app
        .post("/achats/orders")
        .acting_as(&admin)
        .json(json!({
            "supplier_id": sup_id,
            "items": [{ "product_id": prod_id, "label": "Amoxicilline 500", "quantity": 3, "unit_price_xaf": 1200 }]
        }))
        .await;
    po_res.assert_created();
    let po_body = po_res.json();
    let po_id: Uuid = serde_json::from_value(po_body["id"].clone()).unwrap();
    assert_eq!(po_body["total_xaf"], 3600);
    assert!(
        po_body["number"]
            .as_str()
            .is_some_and(|n| n.starts_with("BC-"))
    );

    // Réception unique ajoute +3 unités (1 -> 4) et crée une sortie de caisse de 3 600 FCFA.
    app.post(format!("/achats/orders/{po_id}/receive"))
        .acting_as(&admin)
        .json(json!({}))
        .await
        .assert_ok();

    let stock_after = db::query!("SELECT quantity::float8 FROM public.products WHERE id = {prod_id}")
        .scalar::<f64>()
        .await?;
    assert_eq!(stock_after, Some(4.0));

    let cash_out = db::query!(
        "SELECT amount_out_xaf FROM public.cash_entries WHERE purchase_order_id = {po_id}"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(cash_out, Some(3600));

    // Une deuxième réception est refusée sans doubler le stock ni la sortie de caisse.
    app.post(format!("/achats/orders/{po_id}/receive"))
        .acting_as(&admin)
        .json(json!({}))
        .await
        .assert_invalid(&["order"]);

    assert_eq!(
        db::query!("SELECT quantity::float8 FROM public.products WHERE id = {prod_id}")
            .scalar::<f64>()
            .await?,
        Some(4.0)
    );
    assert_eq!(
        db::query!("SELECT count(*) FROM public.cash_entries WHERE purchase_order_id = {po_id}")
            .scalar::<i64>()
            .await?,
        Some(1)
    );

    Ok(())
}
