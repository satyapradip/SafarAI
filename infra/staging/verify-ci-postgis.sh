#!/usr/bin/env bash
# Disposable PostgreSQL acceptance on a GitHub-hosted runner. Test credentials exist only for this job.
set -euo pipefail
: "${RUNNER_TEMP:?requires a disposable CI runner}"
[[ "${GITHUB_ACTIONS:-}" == true ]]
scratch=$(mktemp -d "$RUNNER_TEMP/safarai-db.XXXXXX")
mkdir "$scratch/secrets"
for role in bootstrap migrator runtime; do
  openssl rand -hex 32 > "$scratch/secrets/postgres_$role"
  chmod 444 "$scratch/secrets/postgres_$role"
  echo "::add-mask::$(cat "$scratch/secrets/postgres_$role")"
done
# The image runs initialization as postgres and needs to traverse the mounted directory.
chmod 755 "$scratch/secrets"
db=$(docker run -d --publish 127.0.0.1::5432 \
  -e POSTGRES_USER=safarai_bootstrap -e POSTGRES_DB=safarai_staging \
  -e POSTGRES_PASSWORD_FILE=/run/secrets/postgres_bootstrap \
  -v "$scratch/secrets:/run/secrets:ro" \
  -v "$PWD/infra/staging/read-secret.sh:/opt/safarai/read-secret.sh:ro" \
  -v "$PWD/infra/staging/postgres-init.sh:/docker-entrypoint-initdb.d/99-safarai.sh:ro" \
  postgis/postgis:16-3.7)
trap 'docker rm -fv "$db" >/dev/null' EXIT
port=$(docker port "$db" 5432/tcp | cut -d: -f2)
for attempt in {1..60}; do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U safarai_bootstrap -d safarai_staging >/dev/null; then break; fi
  sleep 1
done
use_role() {
  local pw
  pw=$(cat "$scratch/secrets/postgres_$1")
  export DATABASE_URL="postgresql://safarai_$1:$pw@127.0.0.1:$port/safarai_staging"
  export DIRECT_URL="$DATABASE_URL"
}
use_role migrator
cd backend
mkdir -p "$scratch/prisma/migrations"
cp prisma/schema.prisma "$scratch/prisma/"
cp -r prisma/migrations/{migration_lock.toml,0001_phase1_foundation} "$scratch/prisma/migrations/"
pnpm exec prisma migrate deploy --schema "$scratch/prisma/schema.prisma"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "INSERT INTO users(id,name,email,password_hash) VALUES ('00000000-0000-4000-8000-000000000001','Upgrade fixture','upgrade@example.test','disabled')"
docker exec "$db" pg_dump -Fc -U safarai_bootstrap -d safarai_staging > "$scratch/pre-upgrade.dump"
sha256sum "$scratch/pre-upgrade.dump" > "$scratch/pre-upgrade.sha256"
pnpm exec prisma migrate deploy
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f ../infra/staging/runtime-grants.sql
use_role runtime
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT version(), postgis_version(), current_user, current_setting('transaction_isolation')"
verify_rows() {
  [[ $(psql "$DATABASE_URL" -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM users WHERE email='upgrade@example.test'") == 1 ]]
  [[ $(psql "$DATABASE_URL" -XAt -v ON_ERROR_STOP=1 -c "SELECT (SELECT count(*) FROM users)=1 AND (SELECT count(*) FROM charging_stations)=0 AND (SELECT count(*) FROM charging_sessions)=0") == t ]]
}
verify_rows
[[ $(psql "$DATABASE_URL" -XAt -v ON_ERROR_STOP=1 -c "SELECT NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb AND NOT has_schema_privilege(current_user,'public','CREATE') AND NOT has_table_privilege(current_user,'public._prisma_migrations','SELECT') FROM pg_roles WHERE rolname=current_user") == t ]]
export SAFARAI_INTEGRATION_DB=1
suite_status=0
pnpm exec vitest run --minWorkers=1 --maxWorkers=1 --reporter=json --outputFile="$scratch/db-results.json" \
  src/services/station.capacity.integration.test.ts src/repositories/station.repository.integration.test.ts src/api-integration.test.ts src/routes/password-recovery.integration.test.ts || suite_status=$?
# Report test names only. Assertion details can contain cookies, addresses or recovery tokens.
if (( suite_status != 0 )); then
  if [[ -s "$scratch/db-results.json" ]]; then
    node -e 'for (const suite of require(process.argv[1]).testResults) {
      for (const test of suite.assertionResults) {
        if (test.status === "failed") console.error("Failed:", test.fullName);
      }
    }' "$scratch/db-results.json"
  fi
  exit "$suite_status"
fi
# Vitest 1.6.1 JSON totals include some skipped cases as passes. Read each case status.
node -e 'const report = require(process.argv[1]);
  const cases = report.testResults.flatMap(suite => suite.assertionResults);
  const unpassed = cases.filter(test => test.status !== "passed");
  if (!report.success || !cases.length || unpassed.length ||
      report.testResults.some(suite => suite.status !== "passed" || !suite.assertionResults.length)) {
    console.error("Database suite incomplete:", unpassed.length, "non-passing cases across", cases.length, "reported cases");
    process.exit(1);
  }
  console.log(cases.length, "database-suite tests passed without skips");' "$scratch/db-results.json"
verify_rows
# Restore the pre-upgrade fixture in a second database. The candidate database remains available.
sha256sum -c "$scratch/pre-upgrade.sha256"
docker exec "$db" createdb -U safarai_bootstrap -T template0 safarai_restore_test
docker exec -i "$db" pg_restore --exit-on-error -U safarai_bootstrap -d safarai_restore_test < "$scratch/pre-upgrade.dump"
[[ $(docker exec "$db" psql -U safarai_bootstrap -d safarai_restore_test -XAt -v ON_ERROR_STOP=1 -c "SELECT (SELECT count(*) FROM users WHERE email='upgrade@example.test')=1 AND (SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL)=1 AND ST_Distance(ST_Point(0,0),ST_Point(0,1))=1") == t ]]
echo 'Pre-upgrade restore, migration ledger, fixture and spatial operation verified.'

# The fixture rows below live only in the throwaway container removed by the EXIT trap.
export SAFARAI_GARAGE_SAMPLE="$scratch/garage-samples.json"
pnpm exec vitest run --minWorkers=1 --maxWorkers=1 src/routes/garage-scale.integration.test.ts
node -e 'for (const sample of require(process.argv[1])) console.log("GARAGE_SAMPLE", JSON.stringify(sample))' "$SAFARAI_GARAGE_SAMPLE"
