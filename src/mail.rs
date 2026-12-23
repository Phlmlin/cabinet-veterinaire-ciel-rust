use laravel::mail::{Mailable, Message};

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
