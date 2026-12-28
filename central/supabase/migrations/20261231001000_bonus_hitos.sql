-- V2 · bonus por hitos de vistas (decisión del dueño): por cada publicación de un clipper que llega a un hito, un extra,
-- una sola vez por publicación y por hito. Por defecto: 100.000 vistas → $20, 500.000 → $75, 1.000.000 → $200; se suman.
-- Fuente de verdad: central/pruebas/bonus-hitos.test.ts.
--
-- · ajuste_global.hitos_bonus: la lista [{ vistas, importe }] (de 0 a 10). La cambia quien cambia la tarifa (superadmin) y,
--   como la tarifa, un cambio de una persona vale desde el mes siguiente (tarifa_mes.hitos_bonus guarda lo de antes).
-- · bonus_hito: qué hito cobró cada publicación y en qué mes. Su clave impide pagarlo dos veces.
-- · pago_mes.bonus: lo que suman los hitos del mes. pago_mes.importe pasa a ser el TOTAL (vistas × tarifa + bonus), así
--   quien ya lee importe enseña lo que se cobra de verdad.
-- · calcular_pagos: la de 20261231000500_pago_siendo_clipper.sql más los hitos; las vistas y la tarifa no cambian. Un hito
--   se paga en el mes en que la publicación lo alcanza, así que los alcanzados antes de este mes no se pagan con retraso.
--   Un mes cerrado no cambia nunca.
-- · publicaciones_de_clipper: lo que ha subido un clipper, para su ficha en la app.
--
-- Para deshacerla: calcular_pagos como en 20261231000500, apuntar_tarifa_mes como en 20261218001700, quitar
-- publicaciones_de_clipper, hitos_del_mes, bonus_hito, el índice metrica_vistas y las columnas hitos_bonus y bonus, y por último hitos_validos.

-- ¿Es una lista de hitos válida? Los mismos límites que validarHitos en la app (app/src/lib/bonus.ts).
create or replace function public.hitos_validos(hitos jsonb) returns boolean
language plpgsql immutable
set search_path = public
as $$
declare
  hito jsonb;
begin
  if hitos is null or jsonb_typeof(hitos) <> 'array' then
    return false;
  end if;
  if jsonb_array_length(hitos) > 10 then
    return false;
  end if;
  for hito in select x.elem from jsonb_array_elements(hitos) as x(elem) loop
    if jsonb_typeof(hito -> 'vistas') is distinct from 'number' or jsonb_typeof(hito -> 'importe') is distinct from 'number' then
      return false;
    end if;
    if (hito ->> 'vistas')::numeric not between 1 and 2000000000
       or (hito ->> 'vistas')::numeric <> trunc((hito ->> 'vistas')::numeric)
       or (hito ->> 'importe')::numeric not between 0 and 1000000 then
      return false;
    end if;
  end loop;
  return (select count(*) = count(distinct (x.elem ->> 'vistas')::numeric) from jsonb_array_elements(hitos) as x(elem));
end;
$$;
revoke execute on function public.hitos_validos(jsonb) from public, anon;
grant execute on function public.hitos_validos(jsonb) to authenticated, service_role;

alter table public.ajuste_global
  add column hitos_bonus jsonb not null
    default '[{"vistas": 100000, "importe": 20}, {"vistas": 500000, "importe": 75}, {"vistas": 1000000, "importe": 200}]'::jsonb;
alter table public.ajuste_global
  add constraint ajuste_global_hitos_ok check (public.hitos_validos(hitos_bonus));

alter table public.tarifa_mes
  add column hitos_bonus jsonb not null
    default '[{"vistas": 100000, "importe": 20}, {"vistas": 500000, "importe": 75}, {"vistas": 1000000, "importe": 200}]'::jsonb;

alter table public.pago_mes
  add column bonus numeric not null default 0;
comment on column public.pago_mes.importe is 'Total del mes: vistas × tarifa por 1.000 + bonus.';
comment on column public.pago_mes.bonus is 'Lo que suman los hitos de vistas alcanzados este mes (ya incluido en importe).';

create table public.bonus_hito (
  publicacion_id text not null references public.publicacion (id) on delete cascade,
  vistas bigint not null check (vistas > 0),
  importe numeric not null check (importe >= 0),
  mes date not null check (extract(day from mes) = 1),
  creado_en timestamptz not null default now(),
  primary key (publicacion_id, vistas)
);
create index bonus_hito_mes on public.bonus_hito (mes);
-- Para el máximo de vistas de cada publicación: calcular_pagos se llama cada vez que alguien abre Pagos.
create index metrica_vistas on public.metrica (publicacion_id, vistas) include (mes_pago) where eliminado_en is null;

alter table public.bonus_hito enable row level security;
revoke all on public.bonus_hito from anon;
revoke insert, update, delete on public.bonus_hito from authenticated;
-- La ve quien ve el pago de esa persona (como pago_mes_leer).
create policy bonus_hito_leer on public.bonus_hito for select to authenticated
using (exists (select 1 from public.publicacion p
                where p.id = bonus_hito.publicacion_id
                  and public.rol_en(p.cliente_id) <> 'usuario' and public.ve_de_persona(p.cliente_id, p.persona_id)));

-- La de 20261218001700_tarifa_mes.sql, que ahora también apunta los hitos de antes.
create or replace function public.apuntar_tarifa_mes() returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.tarifa_por_mil is distinct from old.tarifa_por_mil
     or new.trials_cuentan_pago is distinct from old.trials_cuentan_pago
     or new.hitos_bonus is distinct from old.hitos_bonus then
    insert into public.tarifa_mes (mes, tarifa_por_mil, trials_cuentan_pago, hitos_bonus)
    values (date_trunc('month', now() at time zone 'UTC')::date, old.tarifa_por_mil, old.trials_cuentan_pago, old.hitos_bonus)
    on conflict (mes) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.apuntar_tarifa_mes() from public, anon, authenticated;

-- Los hitos que valen en un mes (la misma regla que tarifa_del_mes).
create or replace function public.hitos_del_mes(mes date) returns jsonb
language sql stable security definer
set search_path = public
as $$
  select coalesce(t.hitos_bonus, a.hitos_bonus)
    from public.ajuste_global a
    left join lateral (
      select x.hitos_bonus from public.tarifa_mes x
       where x.mes >= public.primer_dia(hitos_del_mes.mes)
       order by x.mes limit 1) t on true
   where a.id = 'global';
$$;
revoke execute on function public.hitos_del_mes(date) from public, anon;
grant execute on function public.hitos_del_mes(date) to authenticated, service_role;

create or replace function public.calcular_pagos(mes date) returns void
language plpgsql volatile security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  m date := public.primer_dia(mes);
  inicio timestamptz := (public.primer_dia(mes)::timestamp at time zone 'UTC');
  fin timestamptz := ((public.primer_dia(mes) + interval '1 month')::timestamp at time zone 'UTC');
  tarifa numeric;
  con_trials boolean;
  hitos jsonb;
  servicio boolean := public.llama_servicio();
  yo uuid := auth.uid();
begin
  if mes is null then
    raise exception 'Falta el mes' using errcode = '22023';
  end if;
  if not servicio and yo is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  -- De uno en uno (hasta el final de la transacción): dos cálculos a la vez, o uno durante un cierre, no se pisan los hitos.
  perform pg_advisory_xact_lock(hashtext('calcular_pagos'));
  hitos := public.hitos_del_mes(m);
  select t.tarifa_por_mil, t.trials_cuentan_pago into tarifa, con_trials from public.tarifa_del_mes(m) t;
  con_trials := coalesce(con_trials, false);

  with alcance as (
    select c.id as cliente_id, public.rol_en(c.id) as rol
      from public.cliente c
     where c.eliminado_en is null
       and (servicio or public.rol_en(c.id) in ('superadmin', 'admin', 'director', 'admin_clippers', 'clipper'))
       and not exists (select 1 from public.pago_mes x
                        where x.cliente_id = c.id and x.mes = m and x.estado <> 'abierto')
       -- Un mes cerrado no se toca, aunque el cliente no tuviera pagos al cerrarlo.
       and not exists (select 1 from public.mes_cerrado mc where mc.cliente_id = c.id and mc.mes = m)
  ),
  base as (
    select p.id, p.cliente_id, p.persona_id,
           -- 3.9: un Trial que no cuenta como Trial cuenta como feed desde al_feed_en.
           (p.tipo = 'trial' and not con_trials) as por_feed,
           p.al_feed_en, p.publicada_en
      from public.publicacion p
      join alcance a on a.cliente_id = p.cliente_id
     where p.eliminado_en is null
       -- Solo lo publicado: una programada (pendiente con su hora) o una fallida no se paga ni se cuenta.
       and p.estado = 'publicada'
       -- Solo feed, trial si el ajuste DEL MES lo dice, y trial pasado al feed. Fijados y carruseles, nunca.
       and (p.tipo = 'feed' or (p.tipo = 'trial' and (con_trials or p.al_feed_en is not null)))
       -- El clipper, lo suyo; el admin de clippers, lo de sus clippers.
       and (servicio or a.rol not in ('clipper', 'admin_clippers') or public.ve_de_persona(p.cliente_id, p.persona_id))
       -- 20-dic (dueño): solo cobra lo que se publicó SIENDO clipper (por_clipper, fijado al crear la publicación).
       -- Un director que después pasa a clipper no cobra lo anterior; un clipper que cambia de rol sí cobra lo suyo.
       and p.por_clipper
  ),
  pubs as (
    select b.id, b.cliente_id, b.persona_id,
           case when b.por_feed then b.al_feed_en end as al_feed,
           -- Desde cuándo cuenta: la publicación o, si cobra por haber pasado al feed, el paso al feed.
           case when b.por_feed then b.al_feed_en else b.publicada_en end as cuenta_desde
      from base b
  ),
  ganadas as (
    select pb.cliente_id, pb.persona_id, pb.id,
           greatest(0,
             coalesce((select mt.vistas from public.metrica mt
                        where mt.publicacion_id = pb.id and mt.eliminado_en is null
                          and mt.mes_pago <= m
                        order by mt.leida_en desc limit 1), null)
             - greatest(
                 coalesce((select mt.vistas from public.metrica mt
                            where mt.publicacion_id = pb.id and mt.eliminado_en is null
                              and mt.mes_pago < m
                            order by mt.leida_en desc limit 1), 0),
                 -- Lo visto como Trial antes de pasar al feed no se paga.
                 case when pb.al_feed is null then 0
                      else coalesce((select mt.vistas from public.metrica mt
                                      where mt.publicacion_id = pb.id and mt.eliminado_en is null
                                        and mt.leida_en <= pb.al_feed
                                      order by mt.leida_en desc limit 1), 0) end)) as vistas,
           (pb.cuenta_desde >= inicio and pb.cuenta_desde < fin) as del_mes
      from pubs pb
     where pb.cuenta_desde is null or pb.cuenta_desde < fin
  ),
  -- Hitos que cada publicación cruza ESTE mes: el máximo de vistas que cuentan llega ahora y antes de este mes no llegaba.
  -- Con el máximo, y no la última lectura, unas vistas que bajan y vuelven a subir no cruzan dos veces.
  alcanzados as (
    select pb.id as publicacion_id, h.vistas, h.importe
      from pubs pb
     cross join lateral (
       select coalesce((select max(mt.vistas) from public.metrica mt
                         where mt.publicacion_id = pb.id and mt.eliminado_en is null and mt.mes_pago <= m), 0) as hasta_hoy,
              coalesce((select max(mt.vistas) from public.metrica mt
                         where mt.publicacion_id = pb.id and mt.eliminado_en is null and mt.mes_pago < m), 0) as antes) v
     cross join lateral (
       -- Lo visto como Trial antes de pasar al feed no cuenta (como en «ganadas»).
       select case when pb.al_feed is null then 0
                   else coalesce((select mt.vistas from public.metrica mt
                                   where mt.publicacion_id = pb.id and mt.eliminado_en is null
                                     and mt.leida_en <= pb.al_feed
                                   order by mt.leida_en desc limit 1), 0) end as como_trial) f
     cross join lateral jsonb_to_recordset(hitos) as h(vistas numeric, importe numeric)
     where (pb.cuenta_desde is null or pb.cuenta_desde < fin)
       and v.hasta_hoy - f.como_trial >= h.vistas
       and v.antes - f.como_trial < h.vistas
  ),
  -- La clave (publicación, hito) impide pagarlo dos veces: si ya está en un mes cerrado, no se toca ni se devuelve.
  hitos_del_pago as (
    insert into public.bonus_hito as bh (publicacion_id, vistas, importe, mes)
    select al.publicacion_id, al.vistas, al.importe, m
      from alcanzados al
    on conflict (publicacion_id, vistas) do update
       set importe = excluded.importe,
           mes = excluded.mes
     where not exists (select 1 from public.mes_cerrado mc
                         join public.publicacion p on p.cliente_id = mc.cliente_id
                        where p.id = bh.publicacion_id and mc.mes = bh.mes)
    returning bh.publicacion_id, bh.importe
  ),
  -- Los de este mes abierto que ya no tocan (publicación borrada, lectura corregida). Mismo alcance que el cálculo.
  hitos_quitados as (
    delete from public.bonus_hito bh
     using public.publicacion p, alcance a
     where p.id = bh.publicacion_id
       and a.cliente_id = p.cliente_id
       and bh.mes = m
       and (servicio or a.rol not in ('clipper', 'admin_clippers') or public.ve_de_persona(p.cliente_id, p.persona_id))
       and not exists (select 1 from alcanzados al where al.publicacion_id = bh.publicacion_id and al.vistas = bh.vistas)
  ),
  bonos as (
    select pb.cliente_id, pb.persona_id, round(sum(hp.importe), 2) as bonus
      from hitos_del_pago hp
      join pubs pb on pb.id = hp.publicacion_id
     group by pb.cliente_id, pb.persona_id
  ),
  totales as (
    select cliente_id, persona_id,
           coalesce(sum(vistas), 0)::bigint as vistas,
           count(*) filter (where del_mes)::int as publicaciones
      from ganadas
     group by cliente_id, persona_id
  ),
  puestos as (
    insert into public.pago_mes as pm (cliente_id, clipper_id, mes, vistas, publicaciones, tarifa_por_mil, importe, bonus, estado)
    select t.cliente_id, t.persona_id, m, t.vistas, t.publicaciones, tarifa,
           round(t.vistas * tarifa / 1000.0, 2) + coalesce(b.bonus, 0), coalesce(b.bonus, 0), 'abierto'
      from totales t
      left join bonos b on b.cliente_id = t.cliente_id and b.persona_id = t.persona_id
    on conflict (cliente_id, clipper_id, mes) do update
       set vistas = excluded.vistas,
           publicaciones = excluded.publicaciones,
           tarifa_por_mil = excluded.tarifa_por_mil,
           importe = excluded.importe,
           bonus = excluded.bonus
     where pm.estado = 'abierto'
    returning 1
  )
  -- Hallazgo 7: quien ya no sale en los totales (publicaciones borradas, ya no es clipper) queda a 0 en su fila abierta.
  -- Mismo alcance que el cálculo: un clipper o un admin de clippers que recalcula no pone a cero a quien no ve.
  -- Las filas cerradas o pagadas no se tocan (y alcance ya deja fuera el mes entero si hay alguna).
  update public.pago_mes pm
     set vistas = 0, publicaciones = 0, importe = 0, bonus = 0, tarifa_por_mil = tarifa
    from alcance a
   where pm.cliente_id = a.cliente_id
     and pm.mes = m
     and pm.estado = 'abierto'
     and (servicio or a.rol not in ('clipper', 'admin_clippers') or public.ve_de_persona(pm.cliente_id, pm.clipper_id))
     and not exists (select 1 from totales t where t.cliente_id = pm.cliente_id and t.persona_id = pm.clipper_id);
end;
$$;
revoke all on function public.calcular_pagos(date) from public, anon;
grant execute on function public.calcular_pagos(date) to authenticated, service_role;

-- Las 200 publicaciones más recientes de un clipper en un cliente, con sus vistas (última lectura; null = sin leer) y los
-- hitos que ya cobró. La ve quien ve sus pagos (como pago_mes_leer).
create or replace function public.publicaciones_de_clipper(cliente text, clipper uuid)
returns table (id text, tipo text, publicada_en timestamptz, red text, usuario text, gancho text, vistas bigint, hitos jsonb)
language sql stable security definer
set search_path = public
as $$
  select p.id, p.tipo, p.publicada_en, cs.red, cs.usuario, p.gancho,
         (select mt.vistas::bigint from public.metrica mt
           where mt.publicacion_id = p.id and mt.eliminado_en is null
           order by mt.leida_en desc, mt.id desc limit 1),
         coalesce((select jsonb_agg(jsonb_build_object('vistas', bh.vistas, 'importe', bh.importe, 'mes', bh.mes) order by bh.vistas)
                     from public.bonus_hito bh where bh.publicacion_id = p.id), '[]'::jsonb)
    from public.publicacion p
    join public.cuenta_social cs on cs.id = p.cuenta_social_id
   where p.cliente_id = publicaciones_de_clipper.cliente
     and p.persona_id = publicaciones_de_clipper.clipper
     and p.eliminado_en is null
     and p.estado = 'publicada'
     and public.rol_en(p.cliente_id) <> 'usuario'
     and public.ve_de_persona(p.cliente_id, p.persona_id)
   order by p.publicada_en desc nulls last, p.id
   limit 200;
$$;
revoke execute on function public.publicaciones_de_clipper(text, uuid) from public, anon;
grant execute on function public.publicaciones_de_clipper(text, uuid) to authenticated;
