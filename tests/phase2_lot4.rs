use app::models::{Client, ContractType, Employee, User};
use laravel::db;
use laravel::str::Uuid;
use laravel::testing::prelude::*;

#[laravel::test]
async fn employees_contracts_current_selection_30d_expiry_and_file_cleanup(
    app: Application,
) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;
    let today = laravel::now().in_tz("Africa/Libreville")?.date();

    let emp_res = app
        .post("/employes")
        .acting_as(&secretary)
        .json(json!({
            "last_name": "Ndong",
            "first_name": "Paul",
            "job_title": "Auxiliaire vétérinaire",
            "phone": "+241 07 71 72 909",
            "status": "en_poste",
            "hired_on": "2024-01-10"
        }))
        .await;
    emp_res.assert_created();
    let emp_body = emp_res.json();
    let emp_id: Uuid = serde_json::from_value(emp_body["id"].clone()).unwrap();
    assert!(
        emp_body["matricule"]
            .as_str()
            .is_some_and(|m| m.starts_with("EMP-"))
    );

    // 1. Contrat expiré, contrat actif à 30j inclus, contrat futur, et contrat à 31j.
    let past_start = today.checked_sub(200.days()).unwrap();
    let past_end = today.checked_sub(20.days()).unwrap();
    app.post(format!("/employes/{emp_id}/contracts"))
        .acting_as(&secretary)
        .json(json!({
            "contract_type": "stage",
            "start_date": past_start.to_string(),
            "end_date": past_end.to_string(),
            "salary_xaf": 100_000
        }))
        .await
        .assert_created();

    let active_start = today.checked_sub(10.days()).unwrap();
    let active_end_30 = today.checked_add(30.days()).unwrap();
    let file_id_1 = "11111111-1111-4111-8111-111111111111";
    let contract_path_1 = format!("employees/{emp_id}/{file_id_1}-cdd.pdf");
    app.put(format!("/api/contracts?path={contract_path_1}"))
        .acting_as(&secretary)
        .header("content-type", "application/pdf")
        .body("%PDF-1.4\ncdd-1")
        .await
        .assert_no_content();

    let c_active = app
        .post(format!("/employes/{emp_id}/contracts"))
        .acting_as(&secretary)
        .json(json!({
            "contract_type": "cdd",
            "start_date": active_start.to_string(),
            "end_date": active_end_30.to_string(),
            "salary_xaf": 350_000,
            "file_path": contract_path_1
        }))
        .await;
    c_active.assert_created();
    let active_cid: Uuid = serde_json::from_value(c_active.json()["id"].clone()).unwrap();

    // Contrat futur démarrant dans 45 jours.
    let future_start = today.checked_add(45.days()).unwrap();
    let future_end = today.checked_add(90.days()).unwrap();
    app.post(format!("/employes/{emp_id}/contracts"))
        .acting_as(&secretary)
        .json(json!({
            "contract_type": "cdi",
            "start_date": future_start.to_string(),
            "end_date": future_end.to_string(),
            "salary_xaf": 500_000
        }))
        .await
        .assert_created();

    // Vérifier que currentContract choisit le CDD couvrant aujourd'hui (30 jours inclus -> expiring_soon = true).
    app.get(format!("/employes/{emp_id}"))
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .equals("currentContract.id", active_cid.to_string())
        .equals("currentContract.is_expiring_soon", true)
        .equals("currentContract.days_until", 30);

    // Suppression du contrat nettoie aussi la pièce jointe privée.
    app.delete(format!("/employes/{emp_id}/contracts/{active_cid}"))
        .header("accept", "application/json")
        .acting_as(&secretary)
        .await
        .assert_ok();
    assert_eq!(
        db::query!(
            "SELECT count(*) FROM clinic_private.contract_files WHERE path = {contract_path_1}"
        )
        .scalar::<i64>()
        .await?,
        Some(0)
    );

    // Nouveau contrat > 30 jours (31 jours) + pièce jointe -> expiring_soon = false.
    let end_31 = today.checked_add(31.days()).unwrap();
    let file_id_2 = "22222222-2222-4222-8222-222222222222";
    let contract_path_2 = format!("employees/{emp_id}/{file_id_2}-cdi.pdf");
    app.put(format!("/api/contracts?path={contract_path_2}"))
        .acting_as(&secretary)
        .header("content-type", "application/pdf")
        .body("%PDF-1.4\ncdi-2")
        .await
        .assert_no_content();
    app.post(format!("/employes/{emp_id}/contracts"))
        .acting_as(&secretary)
        .json(json!({
            "contract_type": "cdd",
            "start_date": active_start.to_string(),
            "end_date": end_31.to_string(),
            "salary_xaf": 400_000,
            "file_path": contract_path_2
        }))
        .await
        .assert_created();

    app.get(format!("/employes/{emp_id}"))
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .equals("currentContract.is_expiring_soon", false)
        .equals("currentContract.days_until", 31);

    // Secrétaire ne peut pas supprimer un employé ; admin supprime avec motif + nettoyage fichiers.
    app.delete(format!("/employes/{emp_id}"))
        .acting_as(&secretary)
        .json(json!({ "reason": "Test" }))
        .await
        .assert_forbidden();

    app.delete(format!("/employes/{emp_id}"))
        .acting_as(&admin)
        .json(json!({ "reason": "Départ définitif" }))
        .await
        .assert_ok();

    assert!(Employee::find(emp_id).await?.is_none());
    assert_eq!(
        db::query!(
            "SELECT count(*) FROM clinic_private.contract_files WHERE path = {contract_path_2}"
        )
        .scalar::<i64>()
        .await?,
        Some(0)
    );

    Ok(())
}

#[laravel::test]
async fn reports_group_by_owner_sort_by_due_then_billed_and_export_utf8_bom_csv(
    app: Application,
) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let today = laravel::now().in_tz("Africa/Libreville")?.date();
    let actor_id = secretary.id.to_string();

    let c_zero = Client::factory()
        .state(|c, _| {
            c.full_name("Client Soldé")
                .phone("+241 07 71 72 909")
                .contract_type(ContractType::Particulier)
        })
        .create()
        .await?;
    let c_due = Client::factory()
        .state(|c, _| {
            c.full_name("Ferme \"Owendo\"; Nord")
                .phone("+241 06 29 12 886")
                .contract_type(ContractType::Ferme)
        })
        .create()
        .await?;

    // Facture soldée (10 000) pour c_zero, facture partielle (20 000 dont 5 000 payés) pour c_due, et une proforma ignorée.
    app.post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "facture",
            "client_id": c_zero.id,
            "issue_date": today.to_string(),
            "payment_amount": 10_000,
            "items": [{ "label": "Soin", "quantity": 1, "unit_price_xaf": 10_000 }]
        }))
        .await
        .assert_created();

    app.post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "facture",
            "client_id": c_due.id,
            "issue_date": today.to_string(),
            "payment_amount": 5_000,
            "items": [{ "label": "Suivi ferme", "quantity": 1, "unit_price_xaf": 20_000 }]
        }))
        .await
        .assert_created();

    app.post("/factures")
        .acting_as(&secretary)
        .json(json!({
            "kind": "proforma",
            "client_id": c_due.id,
            "issue_date": today.to_string(),
            "items": [{ "label": "Devis", "quantity": 1, "unit_price_xaf": 99_000 }]
        }))
        .await
        .assert_created();

    // Vérifier tri reste dû DESC puis facturé DESC, et totaux hors proforma.
    app.get(format!("/rapports?from={today}&to={today}"))
        .acting_as(&secretary)
        .await
        .assert_inertia()
        .equals("summary.totalBilled", 30_000)
        .equals("summary.totalPaid", 15_000)
        .equals("summary.totalDue", 15_000)
        .equals("clients.0.name", "Ferme \"Owendo\"; Nord")
        .equals("clients.0.due", 15_000)
        .equals("clients.1.name", "Client Soldé")
        .equals("clients.1.due", 0);

    // Export CSV UTF-8 BOM + séparateur point-virgule + guillemets doublés.
    let csv_res = app
        .get(format!("/rapports/export.csv?from={today}&to={today}"))
        .acting_as(&secretary)
        .await;
    csv_res
        .assert_ok()
        .assert_header("content-type", "text/csv; charset=utf-8")
        .assert_header("cache-control", "private, no-store");
    let text = csv_res.text();
    assert!(text.starts_with('\u{FEFF}'));
    assert!(text.contains("\"Ferme \"\"Owendo\"\"; Nord\";+241 06 29 12 886;;ferme;;20000;5000;15000"));
    let _ = actor_id;

    Ok(())
}

#[laravel::test]
async fn audit_logs_settings_logo_propagation_and_admin_reset_all_data(
    app: Application,
) -> laravel::Result<()> {
    let secretary = User::factory().secretary().create().await?;
    let admin = User::factory().admin().create().await?;

    // Secrétaire bloqué sur /journal et /parametres.
    app.get("/journal")
        .acting_as(&secretary)
        .await
        .assert_forbidden();
    app.patch("/parametres")
        .acting_as(&secretary)
        .json(json!({ "clinic_name": "Hack" }))
        .await
        .assert_forbidden();

    // Admin modifie le nom du cabinet et téléverse un logo PNG <= 300 Ko.
    app.patch("/parametres")
        .acting_as(&admin)
        .json(json!({
            "clinic_name": "Clinique CIEL Owendo",
            "clinic_email": "accueil@ciel.ga"
        }))
        .await
        .assert_ok();

    // Logo trop lourd (> 300 Ko) refusé avec 413.
    let huge = vec![0_u8; 301 * 1024];
    app.put("/parametres/logo")
        .acting_as(&admin)
        .header("content-type", "image/png")
        .body(huge)
        .await
        .assert_status(413);

    // Logo PNG valide sauvegardé sans effacer clinic_name ni clinic_email.
    app.put("/parametres/logo")
        .acting_as(&admin)
        .header("accept", "application/json")
        .header("content-type", "image/png")
        .body(b"\x89PNG\r\n\x1a\nlogo".as_slice())
        .await
        .assert_ok();

    app.get("/")
        .await
        .assert_inertia()
        .equals("clinic.clinic_name", "Clinique CIEL Owendo")
        .equals("clinic.clinic_email", "accueil@ciel.ga")
        .satisfies("clinic.clinic_logo_url", |u: String| {
            u.starts_with("data:image/png;base64,")
        });

    // Créer un client et vérifier que reset_all_data exige confirmation et nettoie les données sans supprimer les comptes.
    Client::factory().create().await?;

    app.post("/parametres/reset-all")
        .acting_as(&admin)
        .json(json!({ "reason": "Remise à zéro test", "confirm": "NON" }))
        .await
        .assert_invalid(&["confirm"]);

    app.post("/parametres/reset-all")
        .acting_as(&admin)
        .json(json!({ "reason": "Passage en production", "confirm": "REINITIALISER" }))
        .await
        .assert_ok();

    assert_eq!(
        db::query!("SELECT count(*) FROM public.clients")
            .scalar::<i64>()
            .await?,
        Some(0)
    );
    // Les utilisateurs et paramètres sont préservés, et le journal trace reset_all_data.
    assert!(User::find(admin.id).await?.is_some());
    app.get("/journal?action=reset_all_data")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .has_count("logs", 1);

    Ok(())
}
