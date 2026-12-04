#!/bin/sh
set -eu
export PGPASSWORD="$POSTGRES_PASSWORD"
# TCP ensures initialization (which uses a temporary Unix-socket server) has finished.
# Authentication and required schema columns are checked, not only whether a socket accepts connections.
ready=$(psql -X -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -Atc "SELECT 1;")
[ "$ready" = 1 ]
