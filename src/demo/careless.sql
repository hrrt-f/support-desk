-- What a rushed setup often leaves behind. The security page applies this inside a transaction,
-- runs one attempt against it and rolls everything back. It is never part of the real migration.
alter table public.profiles disable row level security;
alter table public.orders disable row level security;
alter table public.cases disable row level security;
alter table public.refunds disable row level security;
alter table public.events disable row level security;
grant all on all tables in schema public to anon, authenticated;
grant usage on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;
drop trigger events_are_final on public.events;
