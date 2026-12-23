use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
-- ENUMS
CREATE TYPE public.app_role AS ENUM ('admin','secretaire','client');
CREATE TYPE public.contract_type AS ENUM ('aucun','ferme','particulier','toilettage');
CREATE TYPE public.appointment_status AS ENUM ('a_confirmer','confirme','termine','annule','absent');
CREATE TYPE public.invoice_kind AS ENUM ('proforma','facture');
CREATE TYPE public.invoice_status AS ENUM ('emise','payee','annulee','convertie','partiellement_payee');
CREATE TYPE public.payment_method AS ENUM ('especes','mobile_money','virement','cheque');
CREATE TYPE public.po_status AS ENUM ('a_commander','commande','recu','annule');
CREATE TYPE public.movement_kind AS ENUM ('entree','sortie');

-- PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES clinic_private.identities(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO CURRENT_USER;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES clinic_private.identities(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO CURRENT_USER;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = (auth.user_id()::uuid) AND role = 'admin');
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = (auth.user_id()::uuid) AND role IN ('admin','secretaire'));
$$;

CREATE POLICY "profiles_self_or_staff_select" ON public.profiles FOR SELECT TO authenticated
  USING (id = (auth.user_id()::uuid) OR public.is_staff());
CREATE POLICY "profiles_self_insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (auth.user_id()::uuid));
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE TO authenticated USING (id = (auth.user_id()::uuid) OR public.is_admin());

CREATE POLICY "roles_self_or_staff_select" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (auth.user_id()::uuid) OR public.is_staff());

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.name,''), NEW.email)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'client') ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON clinic_private.identities
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- COUNTERS
CREATE TABLE public.counters (
  scope text PRIMARY KEY,
  current_value bigint NOT NULL DEFAULT 0
);
GRANT SELECT ON public.counters TO authenticated;
GRANT ALL ON public.counters TO CURRENT_USER;
ALTER TABLE public.counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "counters_staff_select" ON public.counters FOR SELECT TO authenticated USING (public.is_staff());

CREATE OR REPLACE FUNCTION public.next_counter(_scope text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v bigint;
BEGIN
  INSERT INTO public.counters(scope, current_value) VALUES (_scope, 1)
  ON CONFLICT (scope) DO UPDATE SET current_value = public.counters.current_value + 1
  RETURNING current_value INTO v;
  RETURN v;
END; $$;

-- CLIENTS
CREATE TABLE public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL,
  quartier text,
  email text,
  address text,
  contract_type public.contract_type NOT NULL DEFAULT 'aucun',
  notes text,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.clients (phone);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO authenticated;
GRANT ALL ON public.clients TO CURRENT_USER;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clients_staff_all" ON public.clients FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "clients_own_select" ON public.clients FOR SELECT TO authenticated USING (profile_id = (auth.user_id()::uuid));
CREATE POLICY "clients_admin_delete" ON public.clients FOR DELETE TO authenticated USING (public.is_admin());

-- ANIMALS
CREATE TABLE public.animals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_no text UNIQUE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL,
  species text NOT NULL,
  breed text,
  sex text,
  birth_date date,
  origin text,
  diet text,
  weight_kg numeric(6,2),
  allergies text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.animals TO authenticated;
GRANT ALL ON public.animals TO CURRENT_USER;
ALTER TABLE public.animals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "animals_staff_all" ON public.animals FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "animals_own_select" ON public.animals FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = animals.client_id AND c.profile_id = (auth.user_id()::uuid)));

CREATE OR REPLACE FUNCTION public.set_animal_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.record_no IS NULL THEN
    NEW.record_no := 'ANI-' || lpad(public.next_counter('animal')::text, 6, '0');
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_animal_no BEFORE INSERT ON public.animals FOR EACH ROW EXECUTE FUNCTION public.set_animal_no();

-- APPOINTMENTS
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  animal_id uuid REFERENCES public.animals(id) ON DELETE SET NULL,
  contact_name text,
  contact_phone text,
  quartier text,
  animal_name text,
  species text,
  reason text,
  scheduled_date date NOT NULL,
  scheduled_time time NOT NULL DEFAULT '09:00',
  is_emergency boolean NOT NULL DEFAULT false,
  status public.appointment_status NOT NULL DEFAULT 'a_confirmer',
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'cabinet',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
GRANT ALL ON public.appointments TO CURRENT_USER;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "appt_staff_all" ON public.appointments FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "appt_own_select" ON public.appointments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = appointments.client_id AND c.profile_id = (auth.user_id()::uuid)));

-- CONTRACT REQUESTS
CREATE TABLE public.contract_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_no text UNIQUE,
  contract_type public.contract_type NOT NULL,
  full_name text NOT NULL,
  phone text NOT NULL,
  quartier text,
  message text,
  status text NOT NULL DEFAULT 'nouveau',
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contract_requests TO authenticated;
GRANT ALL ON public.contract_requests TO CURRENT_USER;
ALTER TABLE public.contract_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cr_staff_all" ON public.contract_requests FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE OR REPLACE FUNCTION public.set_contract_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.request_no IS NULL THEN
    NEW.request_no := 'CTR-' || lpad(public.next_counter('contract')::text, 6, '0');
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_contract_no BEFORE INSERT ON public.contract_requests FOR EACH ROW EXECUTE FUNCTION public.set_contract_no();

-- CONSULTATIONS
CREATE TABLE public.consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  animal_id uuid NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  consult_date timestamptz NOT NULL DEFAULT now(),
  weight_kg numeric(6,2),
  temperature_c numeric(4,1),
  diet text,
  diagnosis text,
  treatment text,
  client_summary text,
  internal_note text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consultations TO authenticated;
GRANT ALL ON public.consultations TO CURRENT_USER;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "consult_staff_all" ON public.consultations FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE VIEW public.client_consultations
WITH (security_invoker = true) AS
SELECT c.id, c.animal_id, c.consult_date, c.weight_kg, c.temperature_c, c.diet, c.client_summary
FROM public.consultations c
JOIN public.animals a ON a.id = c.animal_id
JOIN public.clients cl ON cl.id = a.client_id
WHERE cl.profile_id = (auth.user_id()::uuid) OR public.is_staff();
GRANT SELECT ON public.client_consultations TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_animal_constants()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE latest record;
BEGIN
  SELECT weight_kg, diet INTO latest FROM public.consultations
  WHERE animal_id = NEW.animal_id ORDER BY consult_date DESC LIMIT 1;
  UPDATE public.animals SET
    weight_kg = COALESCE(latest.weight_kg, weight_kg),
    diet = COALESCE(latest.diet, diet)
  WHERE id = NEW.animal_id;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_sync_constants AFTER INSERT OR UPDATE ON public.consultations
  FOR EACH ROW EXECUTE FUNCTION public.sync_animal_constants();

-- VACCINATIONS
CREATE TABLE public.vaccinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  animal_id uuid NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  vaccine text NOT NULL,
  given_on date NOT NULL DEFAULT current_date,
  next_due date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vaccinations TO authenticated;
GRANT ALL ON public.vaccinations TO CURRENT_USER;
ALTER TABLE public.vaccinations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vacc_staff_all" ON public.vaccinations FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "vacc_own_select" ON public.vaccinations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.animals a JOIN public.clients c ON c.id=a.client_id WHERE a.id = vaccinations.animal_id AND c.profile_id = (auth.user_id()::uuid)));

-- PRESCRIPTIONS
CREATE TABLE public.prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  animal_id uuid NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL,
  content text NOT NULL,
  validated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prescriptions TO authenticated;
GRANT ALL ON public.prescriptions TO CURRENT_USER;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "presc_staff_all" ON public.prescriptions FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
CREATE POLICY "presc_own_select" ON public.prescriptions FOR SELECT TO authenticated
  USING (validated AND EXISTS (SELECT 1 FROM public.animals a JOIN public.clients c ON c.id=a.client_id WHERE a.id = prescriptions.animal_id AND c.profile_id = (auth.user_id()::uuid)));
"###).unprepared().await?;
    Ok(())
}
