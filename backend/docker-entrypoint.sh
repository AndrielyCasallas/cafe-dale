#!/bin/sh
set -eu

chown -R app:app /app/uploads
exec su-exec app:app ./api
