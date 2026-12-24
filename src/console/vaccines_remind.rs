use laravel::console::{Console, command};

use crate::mail::send_due_vaccine_reminders;

/// Queue email reminders for vaccines due in 7 days or tomorrow.
#[command("vaccines:remind")]
async fn vaccines_remind(console: &mut Console) -> laravel::Result<()> {
    let count = send_due_vaccine_reminders().await?;
    console.line(format!("{count} rappel(s) vaccin mis en file d'attente."));
    Ok(())
}
