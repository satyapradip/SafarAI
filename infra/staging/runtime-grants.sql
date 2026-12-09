-- Migration metadata stays under the migration identity after default table grants.
REVOKE ALL PRIVILEGES ON TABLE public._prisma_migrations FROM safarai_runtime;
