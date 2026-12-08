ALTER TABLE public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.verify_issued_document(character(64), text, character(64)) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.verify_issued_document(character(64), text, character(64)) FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.verify_issued_document(character(64), text, character(64)) FROM authenticated';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'konek_app') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.verify_issued_document(character(64), text, character(64)) TO konek_app';
  END IF;
END
$$;
