// sincronizar-marca.mjs: lleva los commits de una marca a su gemela sin tocar el branding. Dos repos de mentira en una carpeta temporal.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { instalar, quitar, sincronizar } from '../../sincronizar-marca.mjs';

const RAIZ = path.resolve(__dirname, '../..');
let base: string;
let a: string;
let b: string;
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
const escribe = (dir: string, ruta: string, texto: string) => {
  mkdirSync(path.dirname(path.join(dir, ruta)), { recursive: true });
  writeFileSync(path.join(dir, ruta), texto);
};
const lee = (dir: string, ruta: string) => readFileSync(path.join(dir, ruta), 'utf8');
const commit = (dir: string, mensaje: string, ...rutas: string[]) => {
  git(dir, 'add', ...rutas);
  git(dir, '-c', 'user.name=Prueba', '-c', 'user.email=prueba@ejemplo.test', 'commit', '-q', '-m', mensaje);
  return git(dir, 'rev-parse', 'HEAD');
};

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), 'marca con espacios '));
  a = path.join(base, 'maestria');
  b = path.join(base, 'salvaje');
  mkdirSync(a);
  git(a, 'init', '-q', '-b', 'main');
  git(a, 'config', 'user.name', 'Prueba');
  git(a, 'config', 'user.email', 'prueba@ejemplo.test');
  escribe(a, 'codigo.ts', 'uno\ndos\ntres\n');
  escribe(a, 'marca/logo.txt', 'logo de maestria\n');
  escribe(a, 'marca.json', JSON.stringify({ marca: 'maestria', gemela: { carpeta: '../salvaje' }, nunca: ['marca/*', 'marca.json'] }));
  commit(a, 'base', 'codigo.ts', 'marca/logo.txt', 'marca.json');
  execFileSync('git', ['clone', '-q', a, b]);
  git(b, 'config', 'user.name', 'Prueba');
  git(b, 'config', 'user.email', 'prueba@ejemplo.test');
  // La gemela con su marca y con el puntero: «tengo lo de maestria hasta aquí».
  escribe(b, 'marca/logo.txt', 'logo de salvaje\n');
  escribe(b, 'marca.json', JSON.stringify({ marca: 'salvaje', gemela: { carpeta: '../maestria' }, nunca: ['marca/*', 'marca.json'] }));
  escribe(b, '.marca-sincronizada', `${git(a, 'rev-parse', 'HEAD')}\n`);
  commit(b, 'marca salvaje [solo-esta-marca]', 'marca/logo.txt', 'marca.json', '.marca-sincronizada');
  escribe(a, '.marca-sincronizada', `${git(b, 'rev-parse', 'HEAD')}\n`);
  commit(a, 'chore(marca): sincronizado con salvaje', '.marca-sincronizada');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('sincronizar-marca', () => {
  it('lleva un cambio de código a la gemela y deja su branding como estaba', () => {
    escribe(a, 'codigo.ts', 'uno\ndos\ntres\ncuatro\n');
    escribe(a, 'marca/logo.txt', 'logo nuevo de maestria\n');
    const c = commit(a, 'feat: cuatro', 'codigo.ts', 'marca/logo.txt');
    const r = sincronizar({ origen: a, silencio: true });
    expect(r.estado).toBe('hecho');
    expect(lee(b, 'codigo.ts')).toBe('uno\ndos\ntres\ncuatro\n');
    expect(lee(b, 'marca/logo.txt')).toBe('logo de salvaje\n');
    expect(lee(b, '.marca-sincronizada').trim()).toBe(c);
    expect(git(b, 'log', '-2', '--format=%B')).toContain(`Sincronizado-desde: maestria ${c}`);
    expect(git(b, 'status', '--porcelain')).toBe('');
  });

  it('un commit con [solo-esta-marca] no viaja, y uno que solo toca branding tampoco deja rastro', () => {
    escribe(a, 'codigo.ts', 'uno\ndos\ntres\nsolo maestria\n');
    commit(a, 'feat: esto es solo de maestria [solo-esta-marca]', 'codigo.ts');
    escribe(a, 'marca/logo.txt', 'otro logo\n');
    commit(a, 'style: logo', 'marca/logo.txt');
    const r = sincronizar({ origen: a, silencio: true });
    expect(r.estado).toBe('al_dia');
    expect(lee(b, 'codigo.ts')).toBe('uno\ndos\ntres\n');
    expect(lee(b, 'marca/logo.txt')).toBe('logo de salvaje\n');
    expect(git(b, 'log', '--format=%s')).not.toContain('style: logo');
  });

  it('lo que vino de la gemela no se le devuelve (sin ping-pong) y la vuelta también funciona', () => {
    escribe(a, 'codigo.ts', 'uno\ndos\ntres\ncuatro\n');
    commit(a, 'feat: cuatro', 'codigo.ts');
    expect(sincronizar({ origen: a, silencio: true }).estado).toBe('hecho');
    escribe(b, 'nuevo.ts', 'de salvaje\n');
    commit(b, 'feat: nuevo en salvaje', 'nuevo.ts');
    const vuelta = sincronizar({ origen: b, silencio: true });
    expect(vuelta.estado).toBe('hecho');
    expect(vuelta.hechos.map((h: { titulo: string }) => h.titulo)).toEqual(['feat: nuevo en salvaje']);
    expect(lee(a, 'nuevo.ts')).toBe('de salvaje\n');
    expect(lee(a, 'codigo.ts')).toBe('uno\ndos\ntres\ncuatro\n');
    expect(sincronizar({ origen: a, simular: true, silencio: true }).viajan).toEqual([]);
    // Y no se contestan sin fin: sin nada que llevar, ninguna de las dos hace un commit más.
    const cabezas = [git(a, 'rev-parse', 'HEAD'), git(b, 'rev-parse', 'HEAD')];
    expect(sincronizar({ origen: a, silencio: true }).estado).toBe('al_dia');
    expect(sincronizar({ origen: b, silencio: true }).estado).toBe('al_dia');
    expect([git(a, 'rev-parse', 'HEAD'), git(b, 'rev-parse', 'HEAD')]).toEqual(cabezas);
  });

  it('si un commit choca, la gemela se queda como estaba y se dice qué archivo choca', () => {
    escribe(b, 'codigo.ts', 'uno\nDOS de salvaje\ntres\n');
    commit(b, 'feat: dos distinto [solo-esta-marca]', 'codigo.ts');
    escribe(a, 'codigo.ts', 'uno\ndos de maestria\ntres\n');
    commit(a, 'feat: dos', 'codigo.ts');
    const antes = git(b, 'rev-parse', 'HEAD');
    const r = sincronizar({ origen: a, silencio: true });
    expect(r.estado).toBe('choque');
    expect(r.archivos).toEqual(['codigo.ts']);
    expect(git(b, 'rev-parse', 'HEAD')).toBe(antes);
    expect(git(b, 'status', '--porcelain')).toBe('');
    expect(lee(b, 'codigo.ts')).toBe('uno\nDOS de salvaje\ntres\n');
  });

  it.runIf(process.platform === 'darwin')('si cambia el lanzador, rehace el icono de la gemela y lo guarda (el icono es branding y no viaja)', () => {
    escribe(b, 'mac/crear-acceso.sh', 'mkdir -p "Salvaje.app/Contents/MacOS" && cp mac/acceso/lanzador.sh "Salvaje.app/Contents/MacOS/lanzador"\n');
    escribe(b, 'mac/acceso/lanzador.sh', 'viejo\n');
    commit(b, 'acceso [solo-esta-marca]', 'mac/crear-acceso.sh', 'mac/acceso/lanzador.sh');
    escribe(a, 'mac/acceso/lanzador.sh', 'viejo\n');
    commit(a, 'acceso [solo-esta-marca]', 'mac/acceso/lanzador.sh');
    escribe(a, 'mac/acceso/lanzador.sh', 'nuevo\n');
    escribe(a, 'Maestria.app/Contents/MacOS/lanzador', 'nuevo\n');
    commit(a, 'fix: lanzador nuevo', 'mac/acceso/lanzador.sh', 'Maestria.app/Contents/MacOS/lanzador');
    escribe(a, 'marca.json', JSON.stringify({ marca: 'maestria', gemela: { carpeta: '../salvaje' }, nunca: ['marca/*', 'marca.json', '*.app/*'] }));
    commit(a, 'marca [solo-esta-marca]', 'marca.json');
    expect(sincronizar({ origen: a, silencio: true }).estado).toBe('hecho');
    expect(lee(b, 'Salvaje.app/Contents/MacOS/lanzador')).toBe('nuevo\n');
    expect(existsSync(path.join(b, 'Maestria.app'))).toBe(false);
    expect(git(b, 'status', '--porcelain')).toBe('');
  });

  it('--simular no toca nada; con la gemela sucia o sin gemela, tampoco', () => {
    escribe(a, 'codigo.ts', 'uno\ndos\ntres\ncuatro\n');
    commit(a, 'feat: cuatro', 'codigo.ts');
    const antes = git(b, 'rev-parse', 'HEAD');
    expect(sincronizar({ origen: a, simular: true, silencio: true }).viajan).toHaveLength(1);
    escribe(b, 'a-medias.ts', 'x\n');
    expect(sincronizar({ origen: a, silencio: true }).estado).toBe('gemela_sucia');
    expect(git(b, 'rev-parse', 'HEAD')).toBe(antes);
    rmSync(b, { recursive: true, force: true });
    expect(sincronizar({ origen: a, silencio: true }).estado).toBe('sin_gemela');
  });

  it('--instalar añade el aviso tras cada commit sin pisar lo que hubiera, y --quitar lo retira', () => {
    const gancho = path.join(a, '.git/hooks/post-commit');
    writeFileSync(gancho, '#!/bin/sh\necho antes\n', { mode: 0o755 });
    expect(instalar(a)).toBe('instalado');
    expect(instalar(a)).toBe('ya estaba');
    expect(readFileSync(gancho, 'utf8')).toContain('echo antes');
    expect(readFileSync(gancho, 'utf8')).toContain('sincronizar-marca.mjs" --desde-gancho || true');
    expect(quitar(a)).toBe('quitado');
    expect(readFileSync(gancho, 'utf8')).toBe('#!/bin/sh\necho antes\n');
  });
});

describe('marca.json de esta carpeta', () => {
  const config = JSON.parse(readFileSync(path.join(RAIZ, 'marca.json'), 'utf8'));
  it('dice la marca, dónde está la gemela y qué es branding', () => {
    expect(['maestria', 'salvaje']).toContain(config.marca);
    expect(config.gemela.carpeta).toMatch(/^\.\.\/\.\.\/content-dashboard-(maestria|salvaje)\/v[123]$/);
    expect(config.gemela.carpeta).not.toContain(`content-dashboard-${config.marca}`);
    expect(config.gemela.repo).toMatch(/^https:\/\/github\.com\/.+\.git$/);
    for (const p of ['app/public/marca/*', 'app/src/app/icon.png', 'app/src/app/favicon.ico', '*.app/*', 'mac/acceso/puerto', 'marca.json', '.marca-sincronizada']) expect(config.nunca, p).toContain(p);
  });
  it('hay puntero de sincronización', () => expect(existsSync(path.join(RAIZ, '.marca-sincronizada'))).toBe(true));
});
