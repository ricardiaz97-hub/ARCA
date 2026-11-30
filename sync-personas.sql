-- Arca · Datos de contacto sincronizados entre Philly y JEV+
-- Ejecútalo en Supabase → SQL Editor DESPUÉS de spaces.sql. Es seguro repetirlo.
--
-- Qué hace: cuando alguien cambia el TELÉFONO, el CORREO o el CUMPLEAÑOS de una persona en un espacio,
-- se copia solo a su perfil en el otro espacio. Lo demás (nombre, foto, títulos, equipos, notas) sigue
-- siendo de cada espacio, para que JEV+ no vea las notas de Philly y cada quien tenga su foto.
-- Se reconoce que es la misma persona si:
--   · el perfil de JEV+ se trajo con “Traer de Philly” (campo fromPhilly = id de Philly), o
--   · los dos perfiles tienen el mismo correo (el de antes del cambio).
-- Lo hace la base de datos, así funciona aunque quien edite (un líder de JEV+) no tenga acceso a Philly.
--
-- Para quitarlo:  drop trigger if exists arca_people_sync on public.arca_records;
begin;

create or replace function public.arca_people_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k text;
  patch jsonb := '{}'::jsonb;
  gone text[] := '{}';
  old_email text := lower(trim(coalesce(old.data->>'email', '')));
begin
  -- Evita que el cambio copiado vuelva a copiarse (y que se haga un ciclo).
  if pg_trigger_depth() > 1 then return new; end if;
  foreach k in array array['phone', 'email', 'birth'] loop
    if (new.data->k) is distinct from (old.data->k) then
      if new.data ? k and jsonb_typeof(new.data->k) <> 'null' then
        patch := patch || jsonb_build_object(k, new.data->k);
      else
        gone := gone || k;
      end if;
    end if;
  end loop;
  if patch = '{}'::jsonb and cardinality(gone) = 0 then return new; end if;

  update public.arca_records o
     set data = (o.data || patch) - gone
   where o.collection = 'people'
     and o.space <> new.space
     and (
          (new.space = 'philly' and o.data->>'fromPhilly' = new.id)
       or (o.space = 'philly' and new.data->>'fromPhilly' = o.id)
       or (old_email <> '' and lower(trim(coalesce(o.data->>'email', ''))) = old_email)
     );
  return new;
end $$;

drop trigger if exists arca_people_sync on public.arca_records;
create trigger arca_people_sync after update on public.arca_records
  for each row when (new.collection = 'people' and old.collection = 'people')
  execute function public.arca_people_sync();

commit;

-- Para revisar quién está en los dos espacios (mismo correo):
--   select p.data->>'name' as philly, j.data->>'name' as jev, p.data->>'phone' as tel_philly, j.data->>'phone' as tel_jev
--   from public.arca_records p join public.arca_records j
--     on j.collection = 'people' and j.space = 'jev'
--    and (j.data->>'fromPhilly' = p.id or (p.data->>'email' <> '' and lower(j.data->>'email') = lower(p.data->>'email')))
--   where p.collection = 'people' and p.space = 'philly';
