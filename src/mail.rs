use laravel::http::client;
use laravel::mail::{Address, Email, Mailable, Message, SentMessage, Transport};
use serde_json::{Value, json};

pub struct MailjetTransport {
    pub api_key: String,
    pub secret_key: String,
}

fn mailjet_address(addr: &Address) -> Value {
    match addr.name().filter(|n| !n.is_empty()) {
        Some(name) => json!({ "Email": addr.email(), "Name": name }),
        None => json!({ "Email": addr.email() }),
    }
}

impl Transport for MailjetTransport {
    async fn send(&self, email: &Email) -> laravel::Result<SentMessage> {
        let mut msg = json!({
            "From": mailjet_address(email.from()),
            "To": email.to().iter().map(mailjet_address).collect::<Vec<_>>(),
            "Subject": email.subject(),
        });
        if !email.cc().is_empty() {
            msg["Cc"] = json!(email.cc().iter().map(mailjet_address).collect::<Vec<_>>());
        }
        if !email.bcc().is_empty() {
            msg["Bcc"] = json!(email.bcc().iter().map(mailjet_address).collect::<Vec<_>>());
        }
        if let Some(reply_to) = email.reply_to().first() {
            msg["ReplyTo"] = mailjet_address(reply_to);
        }
        if let Some(text) = email.text() {
            msg["TextPart"] = json!(text);
        }
        if let Some(html) = email.html() {
            msg["HTMLPart"] = json!(html);
        }

        let body: Value = client::post("https://api.mailjet.com/v3.1/send")
            .basic_auth(&self.api_key, &self.secret_key)
            .json(json!({ "Messages": [msg] }))
            .ensure_successful()
            .await?
            .json()?;

        let first = &body["Messages"][0];
        if first["Status"].as_str() == Some("error") {
            return Err(laravel::Error::msg(format!("Mailjet rejected message: {first}")));
        }

        let message_id = first["To"][0]["MessageUUID"]
            .as_str()
            .map(ToOwned::to_owned)
            .or_else(|| first["To"][0]["MessageID"].as_i64().map(|id| id.to_string()))
            .unwrap_or_else(|| email.id().to_owned());

        Ok(SentMessage::new(message_id))
    }
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct VerificationCodeMail {
    pub name: String,
    pub code: String,
}

impl Mailable for VerificationCodeMail {
    fn build(&self) -> laravel::Result<Message> {
        Ok(Message::new()
            .subject("Vérifiez votre adresse e-mail — Cabinet Vétérinaire CIEL")
            .text(format!(
                "Bonjour {},\n\nVotre code de vérification est : {}\n\nCe code expire dans 60 minutes.",
                self.name, self.code
            )))
    }
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct PasswordResetCodeMail {
    pub name: String,
    pub code: String,
}

impl Mailable for PasswordResetCodeMail {
    fn build(&self) -> laravel::Result<Message> {
        Ok(Message::new()
            .subject("Réinitialisation du mot de passe — Cabinet Vétérinaire CIEL")
            .text(format!(
                "Bonjour {},\n\nVotre code de réinitialisation est : {}\n\nCe code expire dans 60 minutes.",
                self.name, self.code
            )))
    }
}
