mod inspire;
mod vaccines_remind;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.command("vaccines:remind").daily_at("07:00");
}
