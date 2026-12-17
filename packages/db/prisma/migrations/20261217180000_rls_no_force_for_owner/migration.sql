-- Managed PostgreSQL compatibility (Vercel + Neon / Supabase / RDS).
--
-- RLS is enforced by switching to the non-owner role `dolphin_app`
-- (`SET LOCAL ROLE dolphin_app` inside `withTenantTransaction`). Policies
-- always apply to that role, with or without FORCE.
--
-- FORCE ROW LEVEL SECURITY also applied the policies to the table owner,
-- that is, the role the app connects with. On a superuser connection
-- (docker-compose) Postgres ignored that, but on managed providers the
-- connection role is a non-superuser owner. Every query outside
-- `withTenantTransaction` (auth, onboarding, getTenantDb reads, the seed)
-- then saw zero rows or failed with "new row violates row-level security
-- policy". Dropping FORCE gives every provider the same behaviour the
-- docker-compose deployment already had.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relforcerowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I NO FORCE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END
$$;
