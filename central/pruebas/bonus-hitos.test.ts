// V2 · bonus por hitos de vistas: una vez por publicación y por hito, en el mes en que se alcanza.
// Migración: 20261231001000_bonus_hitos.sql. La misma cuenta en la app: app/pruebas/api/bonus-pagos.test.ts.
// Ejecutar con candado: bash central/scripts/candado.sh bash -c "cd central && supabase db reset && npx vitest run pruebas/bonus-hitos.test.ts"
import { afterEach, describe, expect, it } from 'vitest';
import { clienteServicio, entrarComo, JOHN } from './ayuda.ts';

const MATEO = '00000000-0000-4000-a000-000000000005'; // clipper de John
const CUENTA_MATEO = '01JCUENTAJOHNMATEO0000000';
const MESES = ['2026-06-01', '2026-07-01'];
const PUB = `01JPBONUS${`${Date.now()}`.slice(-8)}`.padEnd(26, '0').slice(0, 26);
const DEFECTO = [{ vistas: 100000, importe: 20 }, { vistas: 500000, importe: 75 }, { vistas: 1000000, importe: 200 }];

const publicar = async () =>
  expect((await clienteServicio().from('publicacion').insert({
    id: PUB, cliente_id: JOHN, cuenta_social_id: CUENTA_MATEO, persona_id: MATEO, version_id: PUB,
    huella_dhash: '0123456789abcdef', tipo: 'feed', estado: 'publicada', publicada_en: '2026-06-05T12:00:00Z',
  })).error).toBeNull();
const leer = async (dia: string, vistas: number) =>
  expect((await clienteServicio().from('metrica').insert({ id: `${PUB.slice(0, 18)}${dia.replaceAll('-', '')}`, publicacion_id: PUB, leida_en: `${dia}T12:00:00Z`, vistas })).error).toBeNull();
const pago = async (mes: string) => {
  const sb = clienteServicio();
  expect((await sb.rpc('calcular_pagos', { mes })).error).toBeNull();
  const { data } = await sb.from('pago_mes').select('vistas, bonus, importe, estado').eq('cliente_id', JOHN).eq('clipper_id', MATEO).eq('mes', mes).single();
  return data;
};

afterEach(async () => {
  const sb = clienteServicio();
  await sb.from('pago_mes').delete().in('mes', MESES);
  await sb.from('mes_cerrado').delete().in('mes', MESES);
  await sb.from('publicacion').delete().eq('id', PUB); // arrastra metrica y bonus_hito
  await sb.from('ajuste_global').update({ hitos_bonus: DEFECTO }).eq('id', 'global');
});

describe('bonus por hitos', () => {
  it.each([[99999, 0, 100], [100000, 20, 120], [1000000, 295, 1295]])('%i vistas: bonus %i, total %i', async (vistas, bonus, importe) => {
    await publicar();
    await leer('2026-06-20', vistas);
    expect(await pago('2026-06-01')).toMatchObject({ vistas, bonus, importe });
    expect(await pago('2026-06-01')).toMatchObject({ vistas, bonus, importe }); // calcular otra vez no suma otra vez
  });

  it('cada hito en su mes; al mes siguiente no se repite aunque las vistas bajen y vuelvan a subir', async () => {
    await publicar();
    await leer('2026-06-20', 110000);
    await leer('2026-06-28', 95000);
    await leer('2026-07-20', 520000);
    expect(await pago('2026-06-01')).toMatchObject({ bonus: 20 });
    expect(await pago('2026-07-01')).toMatchObject({ bonus: 75 });
  });

  it('un mes cerrado no cambia y su hito no se paga otra vez', async () => {
    const sb = clienteServicio();
    await publicar();
    await leer('2026-06-20', 100000);
    expect((await sb.rpc('cerrar_mes', { mes: '2026-06-01' })).error).toBeNull();
    await sb.from('metrica').update({ eliminado_en: new Date().toISOString() }).eq('publicacion_id', PUB);
    await leer('2026-07-20', 100500);
    expect(await pago('2026-07-01')).toMatchObject({ bonus: 0 });
    expect(await pago('2026-06-01')).toMatchObject({ bonus: 20, importe: 120, estado: 'cerrado' });
  });

  it('sin hitos no hay bonus; una lista mal escrita no se guarda', async () => {
    const sb = clienteServicio();
    const guardar = async (hitos_bonus: unknown) => (await sb.from('ajuste_global').update({ hitos_bonus }).eq('id', 'global')).error?.code ?? null;
    expect(await guardar([])).toBeNull();
    await publicar();
    await leer('2026-06-20', 1000000);
    expect(await pago('2026-06-01')).toMatchObject({ bonus: 0, importe: 1000 });
    for (const mal of [[{ vistas: 100, importe: 1 }, { vistas: 100, importe: 2 }], [{ vistas: -1, importe: 1 }], [{ vistas: 'cien', importe: 1 }], [{ vistas: 1.5, importe: 1 }], [5], {}]) {
      expect(await guardar(mal)).toBe('23514');
    }
  });

  it('publicaciones_de_clipper: el clipper ve las suyas con su hito; john (usuario), nada', async () => {
    await publicar();
    await leer('2026-06-20', 100000);
    await pago('2026-06-01');
    const pedir = async (email: string) => (await (await entrarComo(email)).rpc('publicaciones_de_clipper', { cliente: JOHN, clipper: MATEO })).data as { id: string }[];
    expect((await pedir('mateo@prueba.local')).find((p) => p.id === PUB)).toMatchObject({ vistas: 100000, hitos: [{ vistas: 100000, importe: 20, mes: '2026-06-01' }] });
    expect(await pedir('john@prueba.local')).toEqual([]);
  });
});
