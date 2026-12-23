use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(r###"
CREATE TYPE public.employment_contract_type AS ENUM ('cdi','cdd','stage','prestation');
CREATE TYPE public.employee_status AS ENUM ('en_poste','sorti');

CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricule text UNIQUE,
  last_name text NOT NULL,
  first_name text NOT NULL,
  job_title text,
  phone text,
  email text,
  quartier text,
  address text,
  status public.employee_status NOT NULL DEFAULT 'en_poste',
  hired_on date,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employees TO authenticated;
GRANT ALL ON public.employees TO CURRENT_USER;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage employees" ON public.employees FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE TABLE public.employee_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  contract_type public.employment_contract_type NOT NULL,
  start_date date NOT NULL,
  end_date date,
  salary_xaf bigint NOT NULL DEFAULT 0,
  file_path text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_contracts TO authenticated;
GRANT ALL ON public.employee_contracts TO CURRENT_USER;
ALTER TABLE public.employee_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage employee contracts" ON public.employee_contracts FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE INDEX idx_employee_contracts_employee ON public.employee_contracts(employee_id, start_date DESC);

CREATE OR REPLACE FUNCTION public.set_employee_matricule()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.matricule IS NULL THEN
    NEW.matricule := 'EMP-' || lpad(public.next_counter('employee')::text, 6, '0');
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.set_employee_matricule() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER trg_employee_matricule BEFORE INSERT ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.set_employee_matricule();

CREATE OR REPLACE FUNCTION public.audit_employees()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit('employee_created', 'employees', NEW.id,
      jsonb_build_object('matricule', NEW.matricule, 'name', NEW.first_name || ' ' || NEW.last_name, 'job_title', NEW.job_title));
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.write_audit('employee_deleted', 'employees', OLD.id,
      jsonb_build_object('matricule', OLD.matricule, 'name', OLD.first_name || ' ' || OLD.last_name));
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.write_audit('employee_status_changed', 'employees', NEW.id,
      jsonb_build_object('matricule', NEW.matricule, 'old_status', OLD.status, 'new_status', NEW.status));
  END IF;
  RETURN NULL;
END; $$;
REVOKE EXECUTE ON FUNCTION public.audit_employees() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER trg_audit_employees AFTER INSERT OR UPDATE OR DELETE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.audit_employees();

CREATE OR REPLACE FUNCTION public.audit_employee_contracts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE emp public.employees;
BEGIN
  SELECT * INTO emp FROM public.employees WHERE id = COALESCE(NEW.employee_id, OLD.employee_id);
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit('employee_contract_created', 'employee_contracts', NEW.id,
      jsonb_build_object('matricule', emp.matricule, 'contract_type', NEW.contract_type,
        'start_date', NEW.start_date, 'end_date', NEW.end_date, 'salary_xaf', NEW.salary_xaf));
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.salary_xaf IS DISTINCT FROM OLD.salary_xaf THEN
      PERFORM public.write_audit('employee_salary_changed', 'employee_contracts', NEW.id,
        jsonb_build_object('matricule', emp.matricule, 'old_salary_xaf', OLD.salary_xaf, 'new_salary_xaf', NEW.salary_xaf));
    END IF;
    IF NEW.file_path IS DISTINCT FROM OLD.file_path AND NEW.file_path IS NOT NULL THEN
      PERFORM public.write_audit('employee_contract_file_uploaded', 'employee_contracts', NEW.id,
        jsonb_build_object('matricule', emp.matricule, 'file_path', NEW.file_path));
    END IF;
  END IF;
  RETURN NULL;
END; $$;
REVOKE EXECUTE ON FUNCTION public.audit_employee_contracts() FROM PUBLIC, anonymous, authenticated;
CREATE TRIGGER trg_audit_employee_contracts AFTER INSERT OR UPDATE ON public.employee_contracts
  FOR EACH ROW EXECUTE FUNCTION public.audit_employee_contracts();
"###).unprepared().await?;
    Ok(())
}
