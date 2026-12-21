-- Arca · Ventas conjuntas de Philly y JEV+
-- Ejecútalo en Supabase → SQL Editor DESPUÉS de spaces.sql. Es seguro repetirlo.
--
-- Qué hace: crea un lugar común (space = 'comun') para la venta mensual de los dos ministerios.
-- Solo la colección 'ventas' de ese lugar, y solo la pueden ver y usar quienes entran a Philly o a JEV+.
-- No cambia nada de lo que ya existe: las políticas nuevas se SUMAN a las de spaces.sql
-- (y funcionan igual antes o después de cerrar-acceso.sql).
--
-- Para quitarlo:
--   drop policy if exists arca_comun_select on public.arca_records;
--   drop policy if exists arca_comun_insert on public.arca_records;
--   drop policy if exists arca_comun_update on public.arca_records;
--   drop policy if exists arca_comun_delete on public.arca_records;
begin;

create or replace function public.arca_in_any_space() returns boolean
language sql stable security definer set search_path = public as $$
  select public.arca_my_email() <> '' and (public.arca_can_access('philly') or public.arca_can_access('jev'));
$$;

drop policy if exists arca_comun_select on public.arca_records;
drop policy if exists arca_comun_insert on public.arca_records;
drop policy if exists arca_comun_update on public.arca_records;
drop policy if exists arca_comun_delete on public.arca_records;
create policy arca_comun_select on public.arca_records for select to authenticated
  using (space = 'comun' and collection = 'ventas' and public.arca_in_any_space());
create policy arca_comun_insert on public.arca_records for insert to authenticated
  with check (space = 'comun' and collection = 'ventas' and public.arca_in_any_space());
create policy arca_comun_update on public.arca_records for update to authenticated
  using (space = 'comun' and collection = 'ventas' and public.arca_in_any_space())
  with check (space = 'comun' and collection = 'ventas' and public.arca_in_any_space());
create policy arca_comun_delete on public.arca_records for delete to authenticated
  using (space = 'comun' and collection = 'ventas' and public.arca_in_any_space());

commit;
