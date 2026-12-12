-- Run once as the PostgreSQL superuser:  psql -U postgres -f setup-database.sql
CREATE USER livequiz WITH PASSWORD 'devpass';
CREATE DATABASE livequiz OWNER livequiz;
CREATE DATABASE livequiz_test OWNER livequiz;
