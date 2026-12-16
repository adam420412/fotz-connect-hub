-- Store supplemental data separately from leads and deals. No client data in migrations.
create table if not exists public.crm_atlas (
  key text primary key,
  payload jsonb not null
);
alter table public.crm_atlas enable row level security;
revoke all on public.crm_atlas from public, anon, authenticated;
grant select on public.crm_atlas to authenticated;
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'crm_atlas' and policyname = 'atlas_crm_read'
  ) then
    create policy atlas_crm_read on public.crm_atlas for select to authenticated
      using (public.has_role((select auth.uid()),'admin'::public.app_role)
        or public.has_role((select auth.uid()),'manager'::public.app_role));
  end if;
end $$;
