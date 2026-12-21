-- Arca · Candado de las Cuentas (Philly y JEV+)
-- Ejecútalo en Supabase → SQL Editor DESPUÉS de spaces.sql. Es seguro repetirlo.
--
-- Qué hace: todos los del espacio pueden VER la colección 'cuentas', pero solo pueden
-- crear, cambiar o borrar movimientos:
--   · los admin del espacio (rol 'admin' en arca_members),
--   · en Philly, Ricardo y Andrés (ids fijos de APPROVERS en index.html),
--   · y las personas que un admin marcó en Cuentas → “Quién puede editar” (registro cuentas/editors).
-- La lista de quién puede editar (cuentas/editors) solo la cambian los admin.
-- Sin este SQL la app ya oculta los botones, pero la base de datos no lo impide.
--
-- Para quitarlo:  drop trigger if exists arca_cuentas_guard on public.arca_records;
begin;

create or replace function public.arca_cuentas_puede(s text, solo_admin boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select public.arca_my_email() <> '' and (
       public.arca_is_admin(s)
    or (s = 'philly' and exists (
          select 1 from public.arca_records p
          where p.space = 'philly' and p.collection = 'people'
            and p.id in ('mult2ujll39ya','mult3wdds4r3d')
            and lower(coalesce(p.data->>'email','')) = public.arca_my_email()))
    or (not solo_admin and exists (
          select 1 from public.arca_records e
          join public.arca_records p
            on p.space = e.space and p.collection = 'people'
           and lower(coalesce(p.data->>'email','')) = public.arca_my_email()
          where e.space = s and e.collection = 'cuentas' and e.id = 'editors'
            and coalesce(e.data->'ids','[]'::jsonb) ? p.id)));
$$;

create or replace function public.arca_cuentas_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- El SQL Editor y las funciones del servidor (service_role) no pasan por el candado.
  if coalesce(auth.role(), '') <> 'authenticated' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    if old.collection = 'cuentas' and not public.arca_cuentas_puede(old.space, old.id = 'editors') then
      raise exception 'Solo quienes llevan las cuentas pueden cambiarlas.' using errcode = '42501';
    end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if new.collection = 'cuentas' and not public.arca_cuentas_puede(new.space, new.id = 'editors') then
      raise exception 'Solo quienes llevan las cuentas pueden cambiarlas.' using errcode = '42501';
    end if;
    return new;
  end if;
  return old;
end $$;

drop trigger if exists arca_cuentas_guard on public.arca_records;
create trigger arca_cuentas_guard before insert or update or delete on public.arca_records
  for each row execute function public.arca_cuentas_guard();

commit;

-- Para revisar quién puede editar en cada espacio:
--   select space, data->'ids' from public.arca_records where collection = 'cuentas' and id = 'editors';
