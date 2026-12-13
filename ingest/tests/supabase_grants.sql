-- Supabase grants table privileges to these roles by default; row-level security is what restricts them.
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
