@echo off
REM Uses the livequiz_test database created by setup-database.sql
set TEST_DB_URL=jdbc:postgresql://localhost:5432/livequiz_test
set TEST_DB_USER=livequiz
set TEST_DB_PASSWORD=devpass
cd /d "%~dp0backend"
mvn test
