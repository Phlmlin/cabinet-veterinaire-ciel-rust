use crate::models::{Representation, User, UserPolicy, staff_locations};
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

#[laravel::input]
#[validate(authorize(UserPolicy::manage_team))]
pub struct LocationInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[validate(required, max_length(120))]
    pub city: String,
    #[validate(required, max_length(120))]
    pub province: String,
    #[validate(required, max_length(300))]
    pub address: String,
    #[validate(required, max_length(40))]
    pub phone: String,
    pub booking_open: bool,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::manage_team, ()).await?;
    let locations = staff_locations(&user, true).await?;
    let members = db::query!("SELECT p.id, p.full_name,
        to_jsonb(ARRAY(SELECT representation_id FROM public.representation_staff s WHERE s.user_id=p.id)) AS locations
        FROM public.profiles p WHERE EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=p.id AND r.role='secretaire')
        ORDER BY p.full_name").select().await?.into_iter().map(|r| -> laravel::Result<_> {
        Ok(json!({"id":r.try_get::<Uuid>("id")?, "name":r.try_get::<String>("full_name")?,
                  "locations":r.try_get::<serde_json::Value>("locations")?}))
    }).collect::<laravel::Result<Vec<_>>>()?;
    Ok(inertia::render("Representations", props! {locations, members}))
}

async fn ensure_default_opening_hours(representation_id: Uuid) -> laravel::Result<()> {
    let has_hours =
        db::query!("SELECT EXISTS(SELECT 1 FROM public.opening_hours WHERE representation_id = {representation_id})")
            .scalar::<bool>()
            .await?;
    if has_hours == Some(true) {
        return Ok(());
    }
    db::query!(
        "INSERT INTO public.opening_hours (representation_id, weekday, is_open, opens_at, closes_at, slot_minutes, capacity) VALUES
         ({representation_id}, 1, true, '08:00', '17:00', 30, 2),
         ({representation_id}, 2, true, '08:00', '17:00', 30, 2),
         ({representation_id}, 3, true, '08:00', '17:00', 30, 2),
         ({representation_id}, 4, true, '08:00', '17:00', 30, 2),
         ({representation_id}, 5, true, '08:00', '17:00', 30, 2),
         ({representation_id}, 6, true, '09:00', '16:00', 30, 2),
         ({representation_id}, 0, false, '08:00', '17:00', 30, 1)
         ON CONFLICT (representation_id, weekday, opens_at) DO NOTHING"
    )
    .statement()
    .await?;
    Ok(())
}

pub async fn store(Valid(form): Valid<LocationInput>) -> laravel::Result<Redirect> {
    let LocationInput {
        name,
        city,
        province,
        address,
        phone,
        booking_open,
    } = form;
    let inserted = db::query!(
        "INSERT INTO public.representations (name,city,province,address,phone,booking_open)
        VALUES ({name},{city},{province},{address},{phone},{booking_open}) ON CONFLICT (name) DO NOTHING RETURNING id"
    )
    .scalar::<Uuid>()
    .await?;
    let Some(id) = inserted else {
        invalid!(name => "Ce nom est déjà utilisé.");
    };
    if booking_open {
        ensure_default_opening_hours(id).await?;
    }
    Ok(Redirect::back().with("status", "Cabinet créé."))
}

pub async fn update(location: Representation, Valid(form): Valid<LocationInput>) -> laravel::Result<Redirect> {
    let LocationInput {
        name,
        city,
        province,
        address,
        phone,
        booking_open,
    } = form;
    let id = location.id;
    let result = db::query!(
        "UPDATE public.representations SET name={name},city={city},province={province},
        address={address},phone={phone},booking_open={booking_open} WHERE id={id}"
    )
    .update()
    .await;
    if let Err(err) = result {
        if db::is_unique_violation(&err) {
            invalid!(name => "Ce nom est déjà utilisé.");
        }
        return Err(err);
    }
    if booking_open {
        ensure_default_opening_hours(id).await?;
    }
    Ok(Redirect::back().with("status", "Cabinet mis à jour."))
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage_team))]
pub struct Assignment {
    pub assigned: bool,
}

pub async fn assign(
    Params((location, member)): Params<(Uuid, Uuid)>,
    Valid(form): Valid<Assignment>,
) -> laravel::Result<Redirect> {
    Representation::find_or_fail(location).await?;
    if form.assigned {
        let eligible =
            db::query!("SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id={member} AND role='secretaire')")
                .scalar::<bool>()
                .await?;
        if eligible != Some(true) {
            return Err(laravel::abort(404));
        }
        db::query!("INSERT INTO public.representation_staff VALUES ({member},{location}) ON CONFLICT DO NOTHING")
            .insert()
            .await?;
    } else {
        db::query!("DELETE FROM public.representation_staff WHERE user_id={member} AND representation_id={location}")
            .delete()
            .await?;
    }
    Ok(Redirect::back().with("status", "Affectation enregistrée."))
}

#[laravel::input]
#[validate(authenticated)]
pub struct Selection {
    pub location: Option<Uuid>,
}

fn branch_switch_destination(referer: Option<&str>) -> &'static str {
    let Some(raw) = referer else {
        return "/tableau-de-bord";
    };
    let path = raw
        .split_once("://")
        .and_then(|(_, rest)| rest.split_once('/').map(|(_, p)| p))
        .unwrap_or_else(|| raw.trim_start_matches('/'));
    let clean = format!("/{}", path.split(['?', '#']).next().unwrap_or(""));
    match clean.as_str() {
        "/tableau-de-bord" => "/tableau-de-bord",
        "/agenda" => "/agenda",
        "/disponibilites" => "/disponibilites",
        "/clients" => "/clients",
        "/animaux" => "/animaux",
        "/vaccins" => "/vaccins",
        "/contrats" => "/contrats",
        "/factures" => "/factures",
        "/caisse" => "/caisse",
        "/stock" => "/stock",
        "/achats" => "/achats",
        "/rapports" => "/rapports",
        "/employes" => "/employes",
        "/representations" => "/representations",
        "/equipe" => "/equipe",
        "/journal" => "/journal",
        "/parametres" => "/parametres",
        p if p.starts_with("/clients/") => "/clients",
        p if p.starts_with("/animaux/") => "/animaux",
        p if p.starts_with("/factures/") => "/factures",
        p if p.starts_with("/employes/") => "/employes",
        _ => "/tableau-de-bord",
    }
}

pub async fn select(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<Selection>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::access_backoffice, ()).await?;
    let (form, request) = input.into_parts();
    let admin = user.is_admin().await?;
    let locations = staff_locations(&user, admin).await?;
    let session = request.session()?;
    match form.location {
        Some(id) if locations.iter().any(|l| l.id == id) => {
            session.put("representation_id", id);
        }
        None if admin => {
            session.forget("representation_id");
        }
        _ => return Err(laravel::abort(403)),
    }
    let destination = branch_switch_destination(request.header("referer"));
    Ok(Redirect::to(destination))
}
