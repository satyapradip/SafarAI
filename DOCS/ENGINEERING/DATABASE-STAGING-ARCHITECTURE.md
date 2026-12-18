# SafarAI staging database and recovery

The [migration directory](../../backend/prisma/migrations) defines the schema for this checkout. Check all seven migrations on the isolated target. Use [the release checklist](07-mvp-and-release.md) to verify runtime access after migration.


## PostgreSQL and migrations

Prisma uses [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma) with `DATABASE_URL` and migration `DIRECT_URL`. The schema persists accounts, sessions, vehicles, trips, expenses, SOS, chargers, bookings and provider reconciliation. Migration `0001` creates PostGIS for geography columns, spatial triggers and GiST indexes. PostgreSQL 16 is the repository's existing local major. `postgis/postgis:16-3.7` keeps that major and selects a maintained PostGIS line. The migrations do not declare a 3.4 version dependency. Confirm this combination, extension version and spatial behavior in runtime QA. For old base images, migrate via a logical dump and restore into a fresh volume to avoid in-place OS, libc, extension and collation changes. Use the Linux x64 staging host and record the resolved image digests before runtime acceptance. [PostGIS image compatibility](https://github.com/postgis/docker-postgis)

| Identity | Scope |
| --- | --- |
| `safarai_bootstrap` | PostgreSQL image initialization and approved database operations. Owns the database and preinstalls PostGIS before Prisma attempts its idempotent extension statement. Never mounted into the API or migrator. |
| `safarai_migrator` | CONNECT and CREATE on the isolated database, plus schema USAGE/CREATE. Owns objects it creates during Prisma deploy. No cluster admin or cluster-level database creation privileges. Same dedicated direct URL for both Prisma datasource inputs in the migration container. |
| `safarai_runtime` | CONNECT, schema USAGE, and DML on application tables with sequence access through migration-role default privileges. No schema creation or account administration. The migration job revokes access to `_prisma_migrations` before releasing the API startup gate. |

TCP uses SCRAM authentication on the private data network. Local socket operations in the PostgreSQL container use the official image's local setup and are reserved for operators with container-exec access. Secrets are mandatory separate files. The first-init script runs only on a new volume. Changing those files does not rotate roles on an existing database. PostgreSQL has no host port by default. Prisma connects directly on the private network using its normal client connection pool, with one API replica. PgBouncer, external connection limits and TLS are decisions for a separately approved topology.

The immutable migration order is `0001` foundation and GIS, `0002` trip status, `0003` Live Trip constraints and backfill, `0004` provider reconciliation and quarantine, `0005` private incidents and odometer, `0006` trip records and privacy, then `0007` password recovery. The one-shot job uses `prisma migrate deploy` with Prisma's normal advisory locking, applies the staging grant restriction, and verifies migration status. Run one migrator at a time. A failed job leaves the API startup gate closed. Review the failure privately, taking care to redact connection and fixture data. The `0003` and `0004` preflights intentionally fail on incompatible data. Stop for manual review if any migration is recorded failed. Avoid `db push`, resets and automatic `migrate resolve`.

For upgrade acceptance, restore an approved synthetic `0005` backup into a separate project and volume with compatible roles and extensions, check that its migration ledger ends at `0005`, then allow one staging migrator invocation to advance it. Confirm older trips, SOS and mileage fixtures remain intact, the migration status is current and a second deploy has zero pending migrations. For the repository's direct integration test target guard, follow the [QA handoff](../../AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md). Its supported endpoints are disposable loopback PostgreSQL or explicitly guarded Neon. It does not accept the Compose hostname. Keep the normal Compose data network private.

## Redis

Redis holds trip intents and itinerary state, JWT revocation and refresh claims. The optional charging sync job also uses a bounded Redis lease. The currently inspected rate limiter and Socket.IO rooms are process-local. The installed BullMQ dependency does not establish a running queue worker. Keep one API replica for this design. The in-process API timer purges expired incidents, and no OCM provider worker is scheduled in staging.

Official Redis 7.4 runs as `redis` with an isolated password and named volume. AOF with `appendfsync everysec` reduces restart loss without claiming zero loss. A 192 MB logical limit leaves headroom under the 512 MB container limit, and `noeviction` avoids silently evicting security state. Measure memory and AOF rewrite headroom before tuning. An unavailable Redis fails dependent operations closed in production mode. After a lost or stale Redis recovery point, invalidate staging sessions through an approved rotation before reopening traffic. Validate refresh claims, revocation, and intent behavior after restart. Avoid using live Redis data files as ad hoc backups. If an operator needs a Redis snapshot, take a consistent stopped-volume or approved storage snapshot including the AOF manifest and segments, restore it separately, and apply the same session invalidation decision.

## Backup and restore rehearsal

These commands are for separately approved, synthetic staging data only. Run from the repo in the dedicated staging shell described in the [runbook](STAGING-RUNBOOK.md). This preparation did not execute any of them.

```powershell
$docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
$source = @('compose', '--env-file', 'NUL', '-f', 'compose.staging.yaml', '-p', 'safarai-staging')
$backupDir = Join-Path $env:LOCALAPPDATA ('SafarAI\backups\' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $backupDir | Out-Null
$archive = Join-Path $backupDir 'staging.dump'
$containerArchive = '/tmp/' + [guid]::NewGuid() + '.dump'
& $docker @source exec -T postgres psql -X -v ON_ERROR_STOP=1 -U safarai_bootstrap -d safarai_staging -c "SELECT version(), postgis_full_version();"
if ($LASTEXITCODE) { throw 'Source compatibility check failed' }
& $docker @source exec -T postgres pg_dump -Fc -U safarai_bootstrap -d safarai_staging -f $containerArchive
if ($LASTEXITCODE) { throw 'Dump failed' }
& $docker @source exec -T postgres pg_restore --list $containerArchive
if ($LASTEXITCODE) { throw 'Archive listing failed' }
& $docker @source cp "postgres:$containerArchive" $archive
if ($LASTEXITCODE) { throw 'Backup copy failed' }
Get-FileHash -Algorithm SHA256 -LiteralPath $archive
```

Record the SHA-256, source versions, migration IDs, image digests, and synthetic fixture counts alongside the encrypted backup. Use a new project name and confirm it has **no existing volumes or containers** before this rehearsal. Use a separate, authorized staging secret directory for the rehearsal. The dedicated project starts only PostgreSQL and uses its fresh bootstrap roles and extensions.

```powershell
$restore = @('compose', '--env-file', 'NUL', '-f', 'compose.staging.yaml', '-p', ('safarai-restore-' + [guid]::NewGuid().ToString('N').Substring(0, 12)))
& $docker @restore up -d --wait postgres
if ($LASTEXITCODE) { throw 'Restore database startup failed' }
& $docker @restore exec -T postgres psql -X -v ON_ERROR_STOP=1 -U safarai_bootstrap -d safarai_staging -c "SELECT version(), postgis_full_version(); SELECT to_regclass('public._prisma_migrations') IS NULL AS empty_target;"
if ($LASTEXITCODE) { throw 'Restore target check failed' }
& $docker @restore cp $archive postgres:/tmp/restore.dump
if ($LASTEXITCODE) { throw 'Backup staging failed' }
& $docker @restore exec -T postgres pg_restore --list /tmp/restore.dump
```

Require `empty_target` to be true and compare version, extension set, roles and archive hash against the manifest before restoring. If the archive has TOC entries for preinstalled extension definitions, comments, or already-created schemas such as `public` and PostGIS's `topology`, review a `pg_restore --list`-based restore list. Comment out only the matching definitions and comments after checking that the target already has those schemas and extensions. Keep their data and sequence entries. Save that reviewed list externally as `restore.list` and copy it to the new container. Preserve application object ownership, ACLs, data, and migration ledger. With a matching archive and reviewed list:

```powershell
& $docker @restore cp (Join-Path $backupDir 'restore.list') postgres:/tmp/restore.list
if ($LASTEXITCODE) { throw 'Restore list copy failed' }
& $docker @restore exec -T postgres pg_restore --exit-on-error --single-transaction -U safarai_bootstrap -d safarai_staging --use-list=/tmp/restore.list /tmp/restore.dump
if ($LASTEXITCODE) { throw 'Restore failed. Keep the source volume untouched.' }
& $docker @restore exec -T postgres psql -X -v ON_ERROR_STOP=1 -U safarai_bootstrap -d safarai_staging -c "SELECT postgis_full_version(); SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name; SELECT count(*) FROM public.trips; SELECT has_table_privilege('safarai_runtime','public._prisma_migrations','SELECT') AS leaked_migration_access;"
```

Compare expected synthetic counts, migration IDs, spatial index/query behavior and owner-scoped read/write smoke tests. Retain the source until the restored dataset passes and a cutover is approved. Keep encrypted access-restricted staging backups for an agreed window such as seven daily and four weekly copies, including a retained pre-upgrade backup. Delete rehearsal data or backups only under its approved retention policy. Never use a restore to overwrite an existing volume.
