// Icono de doble clic: mac/crear-acceso.sh crea la .app y mac/acceso/lanzador.sh es el programa que lleva dentro.
// Nada se arranca (solo --simular) y la raíz del repo no se toca (--destino a una carpeta temporal). curl es un guion falso.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

const MAC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(MAC, '..');
const CREAR = path.join(MAC, 'crear-acceso.sh');
const LANZADOR = path.join(MAC, 'acceso', 'lanzador.sh');
const PUERTO = readFileSync(path.join(MAC, 'acceso', 'puerto'), 'utf8').trim();
const valor = (nombre: string) => new RegExp(`^${nombre}="(.+)"$`, 'm').exec(readFileSync(CREAR, 'utf8'))![1];
const APP = `${valor('NOMBRE')}.app`;

let base: string;
let raiz: string;
let falsos: string;

function curlFalso(codigo: string) {
  const f = path.join(falsos, 'curl');
  writeFileSync(f, `#!/bin/sh\nprintf '${codigo}'\n`);
  chmodSync(f, 0o755);
}

function correr(guion: string, args: string[], env: Record<string, string> = {}) {
  return spawnSync('/bin/zsh', [guion, ...args], {
    encoding: 'utf8',
    input: '',
    env: { PATH: `${falsos}:${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: base, TMPDIR: base, ...env },
  });
}

function crear(destino: string): string {
  const r = correr(CREAR, ['--destino', destino]);
  expect(r.status, r.stdout + r.stderr).toBe(0);
  return path.join(destino, APP);
}

const simular = (app: string, env: Record<string, string> = {}) => correr(path.join(app, 'Contents', 'MacOS', 'lanzador'), ['--simular'], env);

// Una copia mínima del proyecto, instalada y sin compilar, en una ruta con espacios.
beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(tmpdir(), 'mclips-acceso-')));
  falsos = path.join(base, 'bin');
  raiz = path.join(base, 'Mis apps', 'con espacios');
  mkdirSync(falsos);
  mkdirSync(path.join(raiz, 'app', 'node_modules'), { recursive: true });
  mkdirSync(path.join(raiz, 'mac', 'acceso'), { recursive: true });
  writeFileSync(path.join(raiz, 'app', 'package.json'), '{}');
  writeFileSync(path.join(raiz, 'mac', 'Instalar Prueba.command'), '');
  copyFileSync(path.join(MAC, 'lanzar.sh'), path.join(raiz, 'mac', 'lanzar.sh'));
  copyFileSync(path.join(MAC, 'acceso', 'puerto'), path.join(raiz, 'mac', 'acceso', 'puerto'));
  curlFalso('000');
});

describe('mac/crear-acceso.sh', () => {
  it('crea la .app con Info.plist válido, icono y lanzador ejecutable; repetirlo la rehace', () => {
    crear(base);
    writeFileSync(path.join(base, APP, 'sobra.txt'), 'x');
    const app = crear(base);
    expect(existsSync(path.join(app, 'sobra.txt'))).toBe(false);

    const plist = path.join(app, 'Contents', 'Info.plist');
    expect(spawnSync('plutil', ['-lint', plist]).status).toBe(0);
    const datos = JSON.parse(spawnSync('plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8' }).stdout);
    expect(datos).toMatchObject({
      CFBundleName: valor('NOMBRE'), CFBundleDisplayName: valor('NOMBRE'), CFBundleIdentifier: valor('IDENTIFICADOR'),
      CFBundleExecutable: 'lanzador', CFBundleIconFile: 'app', CFBundlePackageType: 'APPL', LSUIElement: true,
    });
    expect(statSync(path.join(app, 'Contents', 'Resources', 'app.icns')).size).toBeGreaterThan(0);
    const lanzador = path.join(app, 'Contents', 'MacOS', 'lanzador');
    expect(statSync(lanzador).mode & 0o111).toBe(0o111);
    expect(readFileSync(lanzador, 'utf8')).toBe(readFileSync(LANZADOR, 'utf8'));
  });

  it('--simular no crea nada', () => {
    const r = correr(CREAR, ['--simular', '--destino', raiz]);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain('SIMULACIÓN');
    expect(readdirSync(raiz).sort()).toEqual(['app', 'mac']);
  });
});

describe('la .app guardada en git', () => {
  it('está en la raíz y su lanzador es el de mac/acceso/lanzador.sh (si falla: mac/crear-acceso.sh)', () => {
    const dentro = `${APP}/Contents/MacOS/lanzador`;
    expect(spawnSync('git', ['-C', REPO, 'ls-files', '--error-unmatch', dentro]).status).toBe(0);
    expect(readFileSync(path.join(REPO, dentro), 'utf8')).toBe(readFileSync(LANZADOR, 'utf8'));
  });
});

describe('lanzador --simular', () => {
  it('usa el puerto de mac/acceso/puerto y la raíz donde está la .app, con espacios en la ruta', () => {
    const r = simular(crear(raiz));
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain(`Raíz: ${raiz}\n`);
    expect(r.stdout).toContain(`Puerto: ${PUERTO}\n`);
    expect(r.stdout).toContain('por primera vez: tarda unos minutos');
    expect(r.stdout).toContain('arrancaría mac/lanzar.sh');
  });

  it('MCLIPS_RAIZ y MCLIPS_PUERTO mandan', () => {
    const r = simular(crear(base), { MCLIPS_RAIZ: raiz, MCLIPS_PUERTO: '4455' });
    expect(r.stdout).toContain(`Raíz: ${raiz}\n`);
    expect(r.stdout).toContain('Puerto: 4455\n');
  });

  it('si la app ya responde, enseñaría el cuadro y no arrancaría otra', () => {
    curlFalso('200');
    const r = simular(crear(raiz));
    expect(r.stdout).toContain('«Abrir», «Apagar» y «Cancelar»');
    expect(r.stdout).not.toContain('arrancaría');
  });

  it('sin instalar, avisa con el nombre real del instalador y no hace nada más', () => {
    const vacia = path.join(base, 'vacia');
    mkdirSync(path.join(vacia, 'mac', 'acceso'), { recursive: true });
    for (const f of ['lanzar.sh', 'Instalar Prueba.command', 'acceso/puerto']) copyFileSync(path.join(raiz, 'mac', f), path.join(vacia, 'mac', f));
    const r = simular(crear(vacia));
    expect(r.stdout).toContain('«Instalar Prueba.command»');
    expect(r.stdout).not.toContain('arrancaría');
  });

  it('fuera de su carpeta, lo dice', () => {
    expect(simular(crear(base)).stdout).toContain('No encuentro la carpeta de la app');
  });
});

describe('archivos', () => {
  it('mac/acceso/puerto es un número entre 1024 y 65535', () => {
    expect(PUERTO).toMatch(/^\d+$/);
    expect(Number(PUERTO)).toBeGreaterThanOrEqual(1024);
    expect(Number(PUERTO)).toBeLessThanOrEqual(65535);
  });

  it('ninguna ruta absoluta de este Mac en los scripts', () => {
    for (const f of [CREAR, LANZADOR]) expect(readFileSync(f, 'utf8'), f).not.toContain('/Users/');
  });
});
