-- F7-36: el comentario que escribe quien revisa se guarda también al «Aprobar y publicar» (antes solo al pedir cambios).
-- Envuelve aprobar_envio (20261227000100), que sigue igual: ella comprueba permisos, estado y huellas, y si falla no se
-- guarda nada (todo va en la misma transacción). Función nueva y no un parámetro más: las apps sin actualizar siguen
-- llamando a aprobar_envio.
-- Fuente de verdad: central/pruebas/revision.test.ts.
-- Para deshacerla: drop function public.aprobar_envio_con_comentario(text, text, jsonb).

create function public.aprobar_envio_con_comentario(envio text, comentario text, huellas jsonb default null) returns setof public.encargo
language plpgsql security definer
set search_path = public
as $$
begin
  return query select * from public.aprobar_envio(aprobar_envio_con_comentario.envio, aprobar_envio_con_comentario.huellas);
  update public.envio_revision x
     set comentario = nullif(btrim(aprobar_envio_con_comentario.comentario), '')
   where x.id = aprobar_envio_con_comentario.envio;
end;
$$;
revoke execute on function public.aprobar_envio_con_comentario(text, text, jsonb) from public, anon;
grant execute on function public.aprobar_envio_con_comentario(text, text, jsonb) to authenticated;
