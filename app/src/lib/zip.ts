// F7-8: un ZIP hecho en la propia app (Windows no trae el programa «zip»). Sin comprimir: lo que lleva son JPG, que ya lo están.
import zlib from "node:zlib";

export function crearZip(archivos: { nombre: string; datos: Buffer }[]): Buffer {
  const hoy = new Date();
  const hora = (hoy.getHours() << 11) | (hoy.getMinutes() << 5) | (hoy.getSeconds() >> 1);
  const fecha = ((hoy.getFullYear() - 1980) << 9) | ((hoy.getMonth() + 1) << 5) | hoy.getDate();
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let desplazamiento = 0;
  for (const { nombre, datos } of archivos) {
    const n = Buffer.from(nombre, "utf8");
    // Los 26 bytes que comparten la cabecera local y la del directorio central.
    const comun = Buffer.alloc(26);
    comun.writeUInt16LE(20, 0); // versión 2.0
    comun.writeUInt16LE(0x0800, 2); // nombres en UTF-8
    comun.writeUInt16LE(hora, 6);
    comun.writeUInt16LE(fecha, 8);
    comun.writeUInt32LE(zlib.crc32(datos), 10);
    comun.writeUInt32LE(datos.length, 14);
    comun.writeUInt32LE(datos.length, 18);
    comun.writeUInt16LE(n.length, 22);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    comun.copy(central, 6);
    central.writeUInt32LE(desplazamiento, 42);
    locales.push(Buffer.from("PK\x03\x04", "latin1"), comun, n, datos);
    centrales.push(central, n);
    desplazamiento += 30 + n.length + datos.length;
  }
  const directorio = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(directorio.length, 12);
  fin.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat([...locales, directorio, fin]);
}
