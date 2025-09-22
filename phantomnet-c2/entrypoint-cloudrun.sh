#!/bin/bash
set -e

echo "Starting Gunicorn server for Cloud Run (HTTP only)..."
# Cloud Run handles SSL termination, so we run HTTP internally
# Override the app's PORT config with Cloud Run's dynamic PORT
export PORT=${PORT:-8080}
echo "Using Cloud Run PORT: $PORT"

# Database initialization will happen automatically when the app starts
exec gunicorn --bind 0.0.0.0:$PORT --workers 2 --threads 2 --timeout 300 --preload \
    phantomnet.app:app