#!/usr/bin/env bash
# Local settings. To use a hosted database (e.g. Neon) change DB_URL, DB_USER, DB_PASSWORD.
export DB_URL=jdbc:postgresql://localhost:5432/livequiz
export DB_USER=livequiz
export DB_PASSWORD=devpass
export JWT_SECRET=561734bfa3cf66ce6d4c15510da908ba878714ae9dbe13023908e992485ddc39
export ADMIN_EMAIL=admin@nimbus.local
export ADMIN_PASSWORD=Nb-48617d78569f
cd "$(dirname "$0")/backend" && mvn spring-boot:run
