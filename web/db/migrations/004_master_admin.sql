-- A hidden "break-glass" master admin can sign in and do everything, but never appears in the
-- Team list or the user API, and the dashboard cannot turn it off or change it. Managed only by
-- scripts/create-admin.mjs against the database. For backup access if the normal admin is lost.
alter table admin_users add column hidden boolean not null default false;
