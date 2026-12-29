// Acceso con doble clic (<NOMBRE>.app): mac/crear-acceso.sh y mac/acceso/lanzador.sh. No arranca nada ni toca la raíz del
// repo: la .app se crea en una carpeta temporal y el lanzador solo corre con --simular.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const MAC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(MAC, '..');
const CREAR = path.join(MAC, 'crear-acceso.sh');
const LANZADOR = path.join(MAC, 'acceso', 'lanzador.sh');
const variable = (archivo: string, nombre: string) => new RegExp(`^${nombre}="(.+)"$`, 'm').exec(readFileSync(archivo, 'utf8'))![1];
const APP = `${variable(CREAR, 'NOMBRE')}.app`;

let base: string;
beforeEach(() => { base = realpathSync(mkdtempSync(path.join(tmpdir(), 'mclips-acceso-'))); });
afterEach(() => rmSync(base, { recursive: true, force: true }));

function correr(script: string, args: string[]) {
  return spawnSync('/bin/zsh', [script, ...args], { encoding: 'utf8', input: '', env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: base, TMPDIR: base } });
}

describe('mac/crear-acceso.sh', () => {
  it('crea la .app completa y, si ya existe, la rehace', () => {
    for (let vez = 0; vez < 2; vez++) {
      const r = correr(CREAR, ['--destino', base]);
      expect(r.status, r.stdout + r.stderr).toBe(0);
      const dentro = path.join(base, APP, 'Contents');
      const plist = path.join(dentro, 'Info.plist');
      expect(spawnSync('plutil', ['-lint', plist]).status).toBe(0);
      expect(JSON.parse(spawnSync('plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8' }).stdout)).toEqual({
        CFBundleName: variable(CREAR, 'NOMBRE'),
        CFBundleDisplayName: variable(CREAR, 'NOMBRE'),
        CFBundleIdentifier: variable(CREAR, 'IDENTIFICADOR'),
        CFBundleExecutable: 'lanzador',
        CFBundleIconFile: 'app',
        CFBundlePackageType: 'APPL',
        LSUIElement: true,
        LSArchitecturePriority: ['arm64', 'x86_64'],
      });
      expect(statSync(path.join(dentro, 'Resources', 'app.icns')).size).toBeGreaterThan(0);
      const lanzador = path.join(dentro, 'MacOS', 'lanzador');
      accessSync(lanzador, constants.X_OK);
      expect(readFileSync(lanzador, 'utf8')).toBe(readFileSync(LANZADOR, 'utf8'));
      // Algo de más dentro de la vieja: al rehacerla desaparece.
      expect(existsSync(path.join(dentro, 'sobra.txt'))).toBe(false);
      writeFileSync(path.join(dentro, 'sobra.txt'), 'x');
    }
  });

  it('--simular no crea nada', () => {
    const r = correr(CREAR, ['--simular', '--destino', base]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('SIMULACIÓN');
    expect(readdirSync(base)).toEqual([]);
  });
});

describe('la .app guardada en git', () => {
  it('está en la raíz y su lanzador es el de mac/acceso (si falla: mac/crear-acceso.sh)', () => {
    const lanzador = path.join(REPO, APP, 'Contents', 'MacOS', 'lanzador');
    accessSync(lanzador, constants.X_OK);
    expect(readFileSync(lanzador, 'utf8')).toBe(readFileSync(LANZADOR, 'utf8'));
    const enGit = spawnSync('git', ['-C', REPO, 'ls-files', '--', APP], { encoding: 'utf8' }).stdout.trim().split('\n');
    expect(enGit).toEqual(['Info.plist', 'MacOS/lanzador', 'Resources/app.icns'].map((f) => `${APP}/Contents/${f}`));
  });
});

describe('lanzador --simular', () => {
  // Un proyecto de mentira en una ruta con espacios, con su propio puerto.
  function proyecto() {
    const raiz = path.join(base, 'Mi carpeta con espacios');
    mkdirSync(path.join(raiz, 'mac', 'acceso'), { recursive: true });
    mkdirSync(path.join(raiz, 'app'));
    writeFileSync(path.join(raiz, 'app', 'package.json'), '{}');
    copyFileSync(path.join(MAC, 'lanzar.sh'), path.join(raiz, 'mac', 'lanzar.sh'));
    writeFileSync(path.join(raiz, 'mac', 'Instalar Prueba.command'), '');
    writeFileSync(path.join(raiz, 'mac', 'acceso', 'puerto'), '45871\n');
    expect(correr(CREAR, ['--destino', raiz]).status).toBe(0);
    return { raiz, lanzador: path.join(raiz, APP, 'Contents', 'MacOS', 'lanzador') };
  }

  it('usa el puerto de mac/acceso/puerto y la raíz de su carpeta, aunque la ruta tenga espacios', () => {
    const { raiz, lanzador } = proyecto();
    const r = correr(lanzador, ['--simular']);
    expect(r.stdout, r.stderr).toContain('SIMULACIÓN');
    expect(r.stdout).toContain(`  Raíz: ${raiz}\n`);
    expect(r.stdout).toContain('  Puerto: 45871\n');
  });

  it('sin instalar, manda al instalador de mac/ y no sigue', () => {
    const { lanzador } = proyecto();
    const r = correr(lanzador, ['--simular']);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('«Instalar Prueba.command»');
    expect(r.stdout).not.toContain('arrancaría');
  });

  it('fuera de su carpeta, lo dice y no sigue', () => {
    expect(correr(CREAR, ['--destino', base]).status).toBe(0);
    const r = correr(path.join(base, APP, 'Contents', 'MacOS', 'lanzador'), ['--simular']);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('No encuentro la app junto a este icono');
  });
});

describe('valores', () => {
  it('mac/acceso/puerto es un número entre 1024 y 65535', () => {
    const texto = readFileSync(path.join(MAC, 'acceso', 'puerto'), 'utf8');
    expect(texto).toMatch(/^\d+\n$/);
    expect(Number(texto)).toBeGreaterThanOrEqual(1024);
    expect(Number(texto)).toBeLessThanOrEqual(65535);
  });

  it('ninguna ruta absoluta de un Mac dentro de los scripts', () => {
    for (const f of [CREAR, LANZADOR]) expect(readFileSync(f, 'utf8'), f).not.toContain('/Users/');
  });
});
