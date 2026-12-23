use crate::models::User;
use laravel::db;
use laravel::model::model;
use laravel::prelude::*;
use laravel::str::Uuid;

pub fn representation_owendo() -> Uuid {
    Uuid::from_u128(0x00000000000040008000000000000001)
}

#[model]
pub struct Representation {
    pub id: Uuid,
    pub name: String,
    pub city: String,
    pub province: String,
    pub address: String,
    pub phone: String,
    pub booking_open: bool,
}

pub async fn staff_locations(user: &User, admin: bool) -> laravel::Result<Vec<Representation>> {
    if admin {
        return Representation::query().order_by(Representation::name).get().await;
    }
    let uid = user.id;
    let ids = db::query!("SELECT representation_id FROM public.representation_staff WHERE user_id={uid}")
        .select()
        .await?
        .into_iter()
        .map(|r| r.try_get::<Uuid>("representation_id"))
        .collect::<Result<Vec<_>, _>>()?;
    let locations = Representation::query().order_by(Representation::name).get().await?;
    Ok(locations.into_iter().filter(|item| ids.contains(&item.id)).collect())
}

pub fn current_location(request: &Request, locations: &[Representation], admin: bool) -> Option<Uuid> {
    let selected = request.session().ok().and_then(|s| s.get::<Uuid>("representation_id"));
    selected
        .filter(|id| locations.iter().any(|item| item.id == *id))
        .or_else(|| {
            if !admin || locations.len() == 1 {
                locations.first().map(|item| item.id)
            } else {
                None
            }
        })
}
