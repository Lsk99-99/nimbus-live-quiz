@echo off
REM Local settings. To use a hosted database (e.g. Neon) change DB_URL, DB_USER, DB_PASSWORD.
set DB_URL=jdbc:postgresql://localhost:5432/livequiz
set DB_USER=livequiz
set DB_PASSWORD=devpass
set JWT_SECRET=561734bfa3cf66ce6d4c15510da908ba878714ae9dbe13023908e992485ddc39
set ADMIN_EMAIL=admin@nimbus.local
set ADMIN_PASSWORD=Nb-48617d78569f
cd /d "%~dp0backend"
mvn spring-boot:run
