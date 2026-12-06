-- 0015_role_timeout.sql — R-007, T-023a
--
-- The live dev catalog already carries per-role statement_timeout values
-- (anon 3s, authenticated 8s) but no migration file owns them.  The repair
-- makes the values explicit and identical in every environment: 5s for the
-- two request roles.  service_role keeps the platform default (server-side
-- jobs are not browser requests).
--
-- This is the first file applied through `make migrate` under DR-0010, so it
-- keeps its own transaction.  It changes role settings only; no table ACL.

begin;

alter role anon set statement_timeout = '5s';
alter role authenticated set statement_timeout = '5s';

commit;
