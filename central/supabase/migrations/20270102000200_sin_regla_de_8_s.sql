-- F7-55: fuera la regla de los 8 s. El disparador de 20261225000300 exigía la huella dHash de cada versión para enviarla a
-- la cuenta compartida de otro clipper, y un vídeo de menos de 8 s no la tiene. Desde 20261227000100 lo aprobado lo fija
-- el SHA-256 que saca quien aprueba (vale para cualquier duración), así que esa huella ya no protege nada.
-- La columna huellas_version se queda (opcional): las apps sin actualizar la siguen mandando.
-- Fuente de verdad: central/pruebas/revision-endurecida.test.ts.
-- Para deshacerla: la función y el disparador envio_revision_huella_obligatoria como en 20261225000300.

drop trigger if exists envio_revision_huella_obligatoria on public.envio_revision;
drop function if exists public.envio_revision_huella_obligatoria();
