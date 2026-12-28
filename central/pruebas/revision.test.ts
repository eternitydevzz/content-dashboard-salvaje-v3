// F4a · Revisión y brutos compartidos (V2-FR-029–031), contra el Supabase local y sin la app.
// envio_revision, pedir_cambios, aprobar_envio, dar_check y la RLS de bruto_enlace (el usuario también comparte).
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, CRIS, entrarComo, JOHN } from './ayuda.ts';
// 20261225000300: en la compartida de otro clipper, cada versión con su huella.
const huellas = (vs: string[]) => Object.fromEntries(vs.map((v) => [v, '["0123456789abcdef"]']));
// 20261227000100: en esa cuenta, quien aprueba pasa el SHA-256 de cada versión (lo que bajó su app de Drive).
const shas = (vs: string[]) => Object.fromEntries(vs.map((v, i) => [v, `${'c'.repeat(63)}${i}`]));

const ID = {
  pacheco: '00000000-0000-4000-a000-000000000003',
  mateo: '00000000-0000-4000-a000-000000000005',
  lucia: '00000000-0000-4000-a000-000000000006',
  ana: '00000000-0000-4000-a000-000000000007',
  john: '00000000-0000-4000-a000-000000000008',
};
const CUENTA_MATEO = '01JCUENTAJOHNMATEO0000000';
const CUENTA_ANA = '01JCUENTACRISANA00000000';
const DRIVE = 'https://drive.google.com/drive/folders/mateo-envio-1';
const VERSIONES = ['01JVREV1', '01JVREV2', '01JVREV3', '01JVREV4', '01JVREV5'];

const envios: string[] = [];
const brutos: string[] = [];

afterAll(async () => {
  const sb = clienteServicio();
  if (envios.length) {
    await sb.from('encargo').delete().in('datos->>envio_id', envios);
    await sb.from('envio_revision').delete().in('id', envios);
  }
  if (brutos.length) await sb.from('bruto_enlace').delete().in('id', brutos);
  await sb.from('membresia').update({ en_prueba: true }).eq('persona_id', ID.mateo).eq('cliente_id', JOHN);
});

/** D3-3 (20261224000300): tomar_encargos da uno cada vez; toma hasta vaciar. */
async function tomarTodos(sb: Awaited<ReturnType<typeof entrarComo>>): Promise<{ datos: { envio_id: string } }[]> {
  const todos: { datos: { envio_id: string } }[] = [];
  for (;;) {
    const { data, error } = await sb.rpc('tomar_encargos');
    if (error) throw new Error(error.message);
    if (!(data as unknown[]).length) return todos;
    todos.push(...(data as { datos: { envio_id: string } }[]));
  }
}

/** mateo (clipper en prueba de John) envía 5 versiones con su enlace de Drive. */
async function enviarDeMateo(): Promise<string> {
  const mateo = await entrarComo('mateo@prueba.local');
  const r = await mateo
    .from('envio_revision')
    .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: CUENTA_MATEO, version_ids: VERSIONES, enlace_drive: DRIVE })
    .select('id, estado')
    .single();
  expect(r.error).toBeNull();
  expect(r.data!.estado).toBe('pendiente');
  envios.push(r.data!.id);
  return r.data!.id;
}

describe('envio_revision', () => {
  it('mateo envía 5 versiones y pacheco (director) lo ve en su Revisión con el enlace de Drive', async () => {
    const id = await enviarDeMateo();
    const pacheco = await entrarComo('pacheco@prueba.local');
    const { data, error } = await pacheco.from('envio_revision').select('id, clipper_id, version_ids, enlace_drive, estado').eq('id', id).single();
    expect(error).toBeNull();
    expect(data).toEqual({ id, clipper_id: ID.mateo, version_ids: VERSIONES, enlace_drive: DRIVE, estado: 'pendiente' });
  });

  it('lucia (otro clipper) y ana (otro cliente) no ven el envío de mateo', async () => {
    const id = await enviarDeMateo();
    for (const quien of ['lucia@prueba.local', 'ana@prueba.local']) {
      const { data } = await (await entrarComo(quien)).from('envio_revision').select('id').eq('id', id);
      expect(data).toEqual([]);
    }
  });

  it('nadie envía a nombre de otro ni ya aprobado, y el clipper no cambia su envío a mano', async () => {
    const lucia = await entrarComo('lucia@prueba.local');
    const ajeno = await lucia.from('envio_revision').insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: CUENTA_MATEO, version_ids: VERSIONES, enlace_drive: DRIVE });
    expect(ajeno.error?.code).toBe('42501');
    const mateo = await entrarComo('mateo@prueba.local');
    const aprobado = await mateo
      .from('envio_revision')
      .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: CUENTA_MATEO, version_ids: VERSIONES, enlace_drive: DRIVE, estado: 'aprobado' });
    expect(aprobado.error?.code).toBe('42501');
    const id = await enviarDeMateo();
    await mateo.from('envio_revision').update({ estado: 'aprobado' }).eq('id', id);
    const { data } = await clienteServicio().from('envio_revision').select('estado').eq('id', id).single();
    expect(data!.estado).toBe('pendiente');
  });

  it('la cuenta tiene que ser del mismo cliente', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const r = await mateo.from('envio_revision').insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: CUENTA_ANA, version_ids: VERSIONES, enlace_drive: DRIVE });
    expect(r.error).not.toBeNull();
  });
});

describe('pedir_cambios', () => {
  it('pacheco pide cambios con comentario y mateo lo ve', async () => {
    const id = await enviarDeMateo();
    const pacheco = await entrarComo('pacheco@prueba.local');
    expect((await pacheco.rpc('pedir_cambios', { envio: id, comentario: 'El gancho de la v3 es flojo' })).error).toBeNull();
    const mateo = await entrarComo('mateo@prueba.local');
    const { data } = await mateo.from('envio_revision').select('estado, comentario, revisado_por').eq('id', id).single();
    expect(data).toEqual({ estado: 'cambios', comentario: 'El gancho de la v3 es flojo', revisado_por: ID.pacheco });
  });

  it('un clipper no puede pedir cambios (42501) y un envío ya revisado no se vuelve a revisar (22023)', async () => {
    const id = await enviarDeMateo();
    const lucia = await entrarComo('lucia@prueba.local');
    expect((await lucia.rpc('pedir_cambios', { envio: id, comentario: 'x' })).error?.code).toBe('42501');
    const pacheco = await entrarComo('pacheco@prueba.local');
    expect((await pacheco.rpc('pedir_cambios', { envio: id, comentario: null })).error).toBeNull();
    expect((await pacheco.rpc('aprobar_envio', { envio: id })).error?.code).toBe('22023');
  });
});

// F7-36 (20270102000100): el comentario se guarda también al aprobar.
describe('aprobar_envio_con_comentario', () => {
  it('crea los mismos encargos que aprobar_envio y mateo lee el comentario; uno vacío queda en null', async () => {
    const pacheco = await entrarComo('pacheco@prueba.local');
    const mateo = await entrarComo('mateo@prueba.local');
    for (const [escrito, guardado] of [['  Muy bueno  ', 'Muy bueno'], ['   ', null]] as const) {
      const id = await enviarDeMateo();
      const r = await pacheco.rpc('aprobar_envio_con_comentario', { envio: id, comentario: escrito });
      expect(r.error).toBeNull();
      expect(r.data).toHaveLength(5);
      const { data } = await mateo.from('envio_revision').select('estado, comentario, revisado_por').eq('id', id).single();
      expect(data).toEqual({ estado: 'aprobado', comentario: guardado, revisado_por: ID.pacheco });
      await clienteServicio().from('encargo').delete().eq('datos->>envio_id', id);
    }
  });

  it('un clipper no puede (42501) y su comentario no se guarda', async () => {
    const id = await enviarDeMateo();
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.rpc('aprobar_envio_con_comentario', { envio: id, comentario: 'x' })).error?.code).toBe('42501');
    const { data } = await mateo.from('envio_revision').select('estado, comentario').eq('id', id).single();
    expect(data).toEqual({ estado: 'pendiente', comentario: null });
  });
});

describe('aprobar_envio', () => {
  it('«Aprobar y publicar» crea un encargo publicar por versión, que ejecuta mateo', async () => {
    const id = await enviarDeMateo();
    const pacheco = await entrarComo('pacheco@prueba.local');
    const r = await pacheco.rpc('aprobar_envio', { envio: id });
    expect(r.error).toBeNull();
    const encargos = r.data as { ejecuta: string; pedido_por: string; tipo: string; estado: string; cliente_id: string; datos: Record<string, unknown> }[];
    expect(encargos).toHaveLength(5);
    for (const e of encargos) {
      expect(e).toMatchObject({ ejecuta: ID.mateo, pedido_por: ID.pacheco, tipo: 'publicar', estado: 'pendiente', cliente_id: JOHN });
      expect(e.datos).toMatchObject({ cuenta_social_id: CUENTA_MATEO, tipo: 'trial', envio_id: id });
    }
    expect(encargos.map((e) => e.datos.version_id).sort()).toEqual(VERSIONES);
    const mateo = await entrarComo('mateo@prueba.local');
    const { data } = await mateo.from('envio_revision').select('estado').eq('id', id).single();
    expect(data!.estado).toBe('aprobado');
    expect((await tomarTodos(mateo)).filter((e) => e.datos.envio_id === id)).toHaveLength(5);
  });

  /** La publicación de la semilla en la cuenta de mateo (publicada_en = la hora del db reset), movida a `min` minutos. */
  const PUB_SEMILLA = '01JPUBJOHNMATEO000000000';
  const moverSemilla = async (min: number) => {
    const u = await clienteServicio().from('publicacion').update({ publicada_en: new Date(Date.now() + min * 60_000).toISOString() }).eq('id', PUB_SEMILLA);
    expect(u.error).toBeNull();
  };
  const aprobarYHoras = async () => {
    const id = await enviarDeMateo();
    const pacheco = await entrarComo('pacheco@prueba.local');
    const r = await pacheco.rpc('aprobar_envio', { envio: id });
    expect(r.error).toBeNull();
    const encargos = r.data as { datos: { version_id: string; programada_para?: string } }[];
    expect(encargos.map((e) => e.datos.version_id)).toEqual(VERSIONES);
    for (const e of encargos.slice(1)) expect(e.datos.programada_para).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    return encargos.map((e) => e.datos.programada_para);
  };
  const huecosEntre = (ms: number[]) => ms.slice(1).map((m, i) => (m - ms[i]) / 60_000);

  it('escalona los encargos: el 1.º sin hora y cada siguiente 30–45 min después del anterior (UTC, ISO)', async () => {
    await moverSemilla(-120); // la cuenta no tiene subidas recientes
    const antes = Date.now();
    const horas = await aprobarYHoras();
    expect(horas[0]).toBeUndefined();
    const huecos = huecosEntre([antes, ...horas.slice(1).map((h) => new Date(h!).getTime())]);
    // El 1.º hueco se mide desde antes de llamar (unos ms de margen por arriba).
    huecos.forEach((h, i) => {
      expect(h).toBeGreaterThanOrEqual(30);
      expect(h).toBeLessThanOrEqual(i === 0 ? 45.5 : 45);
    });
  });

  it('si la cuenta tiene una subida hace menos de 30 min (o una programada), el 1.º también va 30–45 min después de ella', async () => {
    for (const min of [-10, 20]) {
      await moverSemilla(min);
      const ultima = Date.now() + min * 60_000;
      const horas = await aprobarYHoras();
      expect(horas[0]).toMatch(/Z$/);
      const huecos = huecosEntre([ultima, ...horas.map((h) => new Date(h!).getTime())]);
      huecos.forEach((h) => {
        expect(h).toBeGreaterThanOrEqual(30);
        expect(h).toBeLessThanOrEqual(45.5);
      });
    }
    await moverSemilla(-120);
  });

  it('3.2 · el caso normal (cuenta propia del clipper) no lleva enlace_drive ni enviado_por', async () => {
    const id = await enviarDeMateo();
    const r = await (await entrarComo('pacheco@prueba.local')).rpc('aprobar_envio', { envio: id });
    expect(r.error).toBeNull();
    for (const e of r.data as { ejecuta: string; datos: Record<string, unknown> }[]) {
      expect(e.ejecuta).toBe(ID.mateo);
      expect(e.datos).not.toHaveProperty('enlace_drive');
      expect(e.datos).not.toHaveProperty('enviado_por');
      expect(e.datos).not.toHaveProperty('sha256');
    }
  });

  it('3.2 · cuenta compartida de otro clipper (lucía): ejecuta lucía y los encargos traen el enlace de Drive', async () => {
    const sb = clienteServicio();
    const cuenta = '01JCUENTAJOHNCOMPARTIDA00';
    const c = await sb.from('cuenta_social').insert({ id: cuenta, cliente_id: JOHN, red: 'instagram', usuario: 'john.compartida.lucia', clipper_id: ID.lucia, compartida: true });
    expect(c.error).toBeNull();
    try {
      const mateo = await entrarComo('mateo@prueba.local');
      const env = await mateo
        .from('envio_revision')
        .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: cuenta, version_ids: VERSIONES.slice(0, 2), enlace_drive: DRIVE, huellas_version: huellas(VERSIONES.slice(0, 2)) })
        .select('id')
        .single();
      expect(env.error).toBeNull();
      envios.push(env.data!.id);
      const r = await (await entrarComo('pacheco@prueba.local')).rpc('aprobar_envio', { envio: env.data!.id, huellas: shas(VERSIONES.slice(0, 2)) });
      expect(r.error).toBeNull();
      const encargos = r.data as { ejecuta: string; datos: Record<string, unknown> }[];
      expect(encargos).toHaveLength(2);
      for (const [i, e] of encargos.entries()) {
        expect(e.ejecuta).toBe(ID.lucia);
        expect(e.datos).toMatchObject({ cuenta_social_id: cuenta, enlace_drive: DRIVE, enviado_por: ID.mateo, envio_id: env.data!.id, sha256: shas(VERSIONES.slice(0, 2))[VERSIONES[i]] });
      }
      expect(encargos.map((e) => e.datos.version_id)).toEqual(VERSIONES.slice(0, 2));
      // Lucía los toma en su app; mateo no.
      expect((await tomarTodos(await entrarComo('lucia@prueba.local'))).filter((e) => e.datos.envio_id === env.data!.id)).toHaveLength(2);
    } finally {
      await sb.from('encargo').delete().eq('datos->>cuenta_social_id', cuenta);
      await sb.from('envio_revision').delete().eq('cuenta_social_id', cuenta);
      await sb.from('cuenta_social').delete().eq('id', cuenta);
    }
  });

  it('enlace por versión · cuenta compartida de lucía con 2 enlaces de archivo: cada encargo lleva el de su versión', async () => {
    const sb = clienteServicio();
    const cuenta = '01JCUENTAJOHNCOMPARTIDA01';
    const c = await sb.from('cuenta_social').insert({ id: cuenta, cliente_id: JOHN, red: 'instagram', usuario: 'john.compartida.lucia2', clipper_id: ID.lucia, compartida: true });
    expect(c.error).toBeNull();
    const enlaces = {
      [VERSIONES[0]]: 'https://drive.google.com/file/d/archivo-v1/view',
      [VERSIONES[1]]: 'https://drive.google.com/file/d/archivo-v2/view',
    };
    try {
      const mateo = await entrarComo('mateo@prueba.local');
      const env = await mateo
        .from('envio_revision')
        .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: cuenta, version_ids: VERSIONES.slice(0, 3), enlace_drive: DRIVE, enlaces_version: enlaces, huellas_version: huellas(VERSIONES.slice(0, 3)) })
        .select('id, enlaces_version')
        .single();
      expect(env.error).toBeNull();
      expect(env.data!.enlaces_version).toEqual(enlaces);
      envios.push(env.data!.id);
      const r = await (await entrarComo('pacheco@prueba.local')).rpc('aprobar_envio', { envio: env.data!.id, huellas: shas(VERSIONES.slice(0, 3)) });
      expect(r.error).toBeNull();
      const encargos = r.data as { ejecuta: string; datos: Record<string, unknown> }[];
      expect(encargos.map((e) => [e.datos.version_id, e.datos.enlace_drive])).toEqual([
        [VERSIONES[0], enlaces[VERSIONES[0]]],
        [VERSIONES[1], enlaces[VERSIONES[1]]],
        [VERSIONES[2], DRIVE], // sin enlace propio: el del envío, como hoy
      ]);
      for (const e of encargos) expect(e).toMatchObject({ ejecuta: ID.lucia, datos: { enviado_por: ID.mateo } });
    } finally {
      await sb.from('encargo').delete().eq('datos->>cuenta_social_id', cuenta);
      await sb.from('envio_revision').delete().eq('cuenta_social_id', cuenta);
      await sb.from('cuenta_social').delete().eq('id', cuenta);
    }
  });

  it('enlace por versión · con la cuenta propia del clipper los encargos siguen sin enlace_drive', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const env = await mateo
      .from('envio_revision')
      .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: CUENTA_MATEO, version_ids: VERSIONES.slice(0, 1), enlace_drive: DRIVE, enlaces_version: { [VERSIONES[0]]: 'https://drive.google.com/file/d/x1/view' } })
      .select('id')
      .single();
    expect(env.error).toBeNull();
    envios.push(env.data!.id);
    const r = await (await entrarComo('pacheco@prueba.local')).rpc('aprobar_envio', { envio: env.data!.id });
    expect(r.error).toBeNull();
    expect((r.data as { datos: Record<string, unknown> }[])[0].datos).not.toHaveProperty('enlace_drive');
  });

  it('enlace por versión · solo de versiones del envío, http(s), sin repetir y en un objeto (23514)', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const malos: unknown[] = [
      { '01JVOTRA': 'https://drive.google.com/file/d/a/view' },
      { [VERSIONES[0]]: 'javascript:alert(1)' },
      { [VERSIONES[0]]: 42 },
      { [VERSIONES[0]]: 'https://drive.google.com/file/d/a/view', [VERSIONES[1]]: 'https://drive.google.com/file/d/a/view' },
      ['https://drive.google.com/file/d/a/view'],
    ];
    for (const enlaces_version of malos) {
      const r = await mateo
        .from('envio_revision')
        .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: CUENTA_MATEO, version_ids: VERSIONES.slice(0, 2), enlace_drive: DRIVE, enlaces_version })
        .select('id')
        .single();
      if (r.data) envios.push(r.data.id);
      expect(r.error?.code, JSON.stringify(enlaces_version)).toBe('23514');
    }
  });

  it('3.2 · a una cuenta de lucía NO compartida mateo ni siquiera puede enviar (RLS de envio_revision, como hoy)', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    const env = await mateo
      .from('envio_revision')
      .insert({ cliente_id: JOHN, clipper_id: ID.mateo, cuenta_social_id: '01JCUENTAJOHNLUCIA0000000', version_ids: VERSIONES.slice(0, 1), enlace_drive: DRIVE })
      .select('id')
      .single();
    expect(env.error?.code).toBe('42501');
  });

  it('un clipper que llama a aprobar_envio recibe 42501, y no se crea ningún encargo', async () => {
    const id = await enviarDeMateo();
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.rpc('aprobar_envio', { envio: id })).error?.code).toBe('42501');
    const { data } = await clienteServicio().from('encargo').select('id').eq('datos->>envio_id', id);
    expect(data).toEqual([]);
  });

  it('el usuario y el admin_clippers tampoco aprueban; un envío que no existe da P0002', async () => {
    const id = await enviarDeMateo();
    for (const quien of ['john@prueba.local', 'coord@prueba.local']) {
      expect((await (await entrarComo(quien)).rpc('aprobar_envio', { envio: id })).error?.code).toBe('42501');
    }
    const pacheco = await entrarComo('pacheco@prueba.local');
    expect((await pacheco.rpc('aprobar_envio', { envio: '01JNOEXISTE000000000000000' })).error?.code).toBe('P0002');
  });
});

describe('dar_check', () => {
  it('pacheco da el check: mateo deja de estar en prueba', async () => {
    const pacheco = await entrarComo('pacheco@prueba.local');
    expect((await pacheco.rpc('dar_check', { persona: ID.mateo, cliente: JOHN })).error).toBeNull();
    const mateo = await entrarComo('mateo@prueba.local');
    const { data } = await mateo.from('membresia').select('en_prueba').eq('persona_id', ID.mateo).eq('cliente_id', JOHN).single();
    expect(data!.en_prueba).toBe(false);
  });

  it('un clipper no se da el check a sí mismo (42501); en otro cliente tampoco', async () => {
    await clienteServicio().from('membresia').update({ en_prueba: true }).eq('persona_id', ID.mateo).eq('cliente_id', JOHN);
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.rpc('dar_check', { persona: ID.mateo, cliente: JOHN })).error?.code).toBe('42501');
    const pacheco = await entrarComo('pacheco@prueba.local');
    expect((await pacheco.rpc('dar_check', { persona: ID.ana, cliente: CRIS })).error?.code).toBe('42501');
    expect((await pacheco.rpc('dar_check', { persona: ID.john, cliente: JOHN })).error?.code).toBe('P0002');
  });
});

describe('quitar_check (auditoría 18-dic, 20261225000500)', () => {
  it('pacheco quita el check a mateo: vuelve a «en prueba»; mateo no se lo quita a lucía ni pacheco a la de otro cliente', async () => {
    await clienteServicio().from('membresia').update({ en_prueba: false }).eq('persona_id', ID.mateo).eq('cliente_id', JOHN);
    const pacheco = await entrarComo('pacheco@prueba.local');
    expect((await pacheco.rpc('quitar_check', { persona: ID.mateo, cliente: JOHN })).error).toBeNull();
    const { data } = await clienteServicio().from('membresia').select('en_prueba').eq('persona_id', ID.mateo).eq('cliente_id', JOHN).single();
    expect(data!.en_prueba).toBe(true);
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.rpc('quitar_check', { persona: ID.lucia, cliente: JOHN })).error?.code).toBe('42501');
    expect((await pacheco.rpc('quitar_check', { persona: ID.ana, cliente: CRIS })).error?.code).toBe('42501');
    expect((await pacheco.rpc('quitar_check', { persona: ID.john, cliente: JOHN })).error?.code).toBe('P0002');
  });
});

describe('bruto_enlace (V2-FR-029)', () => {
  it('john (usuario) pega un enlace de YouTube y mateo lo ve; ana no', async () => {
    const john = await entrarComo('john@prueba.local');
    const r = await john
      .from('bruto_enlace')
      .insert({ cliente_id: JOHN, persona_id: ID.john, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', titulo: 'Directo del martes' })
      .select('id')
      .single();
    expect(r.error).toBeNull();
    brutos.push(r.data!.id);
    const mateo = await entrarComo('mateo@prueba.local');
    const { data } = await mateo.from('bruto_enlace').select('id, url, titulo').eq('id', r.data!.id);
    expect(data).toEqual([{ id: r.data!.id, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', titulo: 'Directo del martes' }]);
    const ana = await entrarComo('ana@prueba.local');
    expect((await ana.from('bruto_enlace').select('id').eq('id', r.data!.id)).data).toEqual([]);
  });

  it('nadie comparte a nombre de otro ni en un cliente ajeno', async () => {
    const john = await entrarComo('john@prueba.local');
    expect((await john.from('bruto_enlace').insert({ cliente_id: JOHN, persona_id: ID.mateo, url: 'https://youtu.be/x' })).error).not.toBeNull();
    expect((await john.from('bruto_enlace').insert({ cliente_id: CRIS, persona_id: ID.john, url: 'https://youtu.be/x' })).error).not.toBeNull();
  });
});
