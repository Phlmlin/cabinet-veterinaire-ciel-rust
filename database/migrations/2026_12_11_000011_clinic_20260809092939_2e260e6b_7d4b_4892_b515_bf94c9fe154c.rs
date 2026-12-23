use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
DELETE FROM public.opening_hours;
INSERT INTO public.opening_hours (weekday, is_open, opens_at, closes_at, slot_minutes, capacity) VALUES
 (1, true, '08:00', '17:00', 30, 2),
 (2, true, '08:00', '17:00', 30, 2),
 (3, true, '08:00', '17:00', 30, 2),
 (4, true, '08:00', '17:00', 30, 2),
 (5, true, '08:00', '17:00', 30, 2),
 (6, true, '09:00', '16:00', 30, 2),
 (0, false, '08:00', '17:00', 30, 1);

DELETE FROM public.schedule_exceptions;

INSERT INTO public.settings (key, value) VALUES
 ('clinic_name', 'Cabinet Vétérinaire CIEL'),
 ('clinic_address', 'Immeuble METRO, carrefour SNI Owendo, 1er étage'),
 ('clinic_landmark', 'Derrière la pédiatrie'),
 ('clinic_city', 'Owendo, Gabon'),
 ('clinic_phone', '+241 077172909'),
 ('clinic_phone2', '+241 062912886'),
 ('clinic_vet', 'Dr. NONTSE LOÏS ALLELA'),
 ('clinic_tagline', 'Avoir un animal de compagnie c''est votre droit, le faire suivre par un vétérinaire est votre devoir.'),
 ('clinic_email', ''),
 ('clinic_logo_url', '')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
"###).unprepared().await?;
    Ok(())
}
