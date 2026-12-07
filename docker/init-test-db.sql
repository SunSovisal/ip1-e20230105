-- Runs once, when the Postgres volume is first created. The e2e tests use this database,
-- so running them never touches your development data.
CREATE DATABASE helpdesk_test;
