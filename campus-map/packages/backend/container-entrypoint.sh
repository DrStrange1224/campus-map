#!/bin/sh
set -eu

attempts=0
max_attempts="${MIGRATION_MAX_ATTEMPTS:-30}"

# Ждём готовности PostgreSQL и применяем миграции; ошибки миграций
# повторяются ограниченное число раз, чтобы контейнер не «висел» вечно.
while true; do
  if node dist/database/migrate.js; then
    break
  fi
  attempts=$((attempts + 1))
  if [ "$attempts" -ge "$max_attempts" ]; then
    echo "Database migration failed after ${attempts} attempts" >&2
    exit 1
  fi
  echo "Waiting for database (${attempts}/${max_attempts})..." >&2
  sleep 2
done

exec node dist/main.js
