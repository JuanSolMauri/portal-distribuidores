/**
 * Lector mínimo de ficheros DBF (dBase / Visual FoxPro), los del programa de gestión.
 * Solo lee: tipos C, M (se ignora el memo), N, F, D, L, I, Y, B y T.
 */

export type ValorDbf = string | number | boolean | null;
export type FilaDbf = Record<string, ValorDbf>;

interface Campo {
  nombre: string;
  tipo: string;
  desde: number;
  largo: number;
}

const latin1 = new TextDecoder("latin1");
const windows1252 = new TextDecoder("windows-1252");

export function leerDbf(datos: ArrayBuffer): FilaDbf[] {
  const v = new DataView(datos);
  const bytes = new Uint8Array(datos);
  if (bytes.length < 32) throw new Error("El archivo DBF está vacío o incompleto.");
  const registros = v.getUint32(4, true);
  const cabecera = v.getUint16(8, true);
  const largoRegistro = v.getUint16(10, true);

  const campos: Campo[] = [];
  let desde = 1; // el primer byte del registro marca si está borrado
  for (let p = 32; p + 32 <= cabecera && bytes[p] !== 0x0d; p += 32) {
    const nombre = latin1.decode(bytes.subarray(p, p + 11)).replace(/\0.*$/s, "").toUpperCase();
    const tipo = String.fromCharCode(bytes[p + 11]);
    const largo = bytes[p + 16];
    campos.push({ nombre, tipo, desde, largo });
    desde += largo;
  }

  const filas: FilaDbf[] = [];
  for (let i = 0; i < registros; i++) {
    const inicio = cabecera + i * largoRegistro;
    if (inicio + largoRegistro > bytes.length) break;
    if (bytes[inicio] === 0x2a) continue; // «*»: registro borrado
    const fila: FilaDbf = {};
    for (const c of campos) {
      const a = inicio + c.desde;
      const trozo = bytes.subarray(a, a + c.largo);
      fila[c.nombre] = valor(c.tipo, trozo, new DataView(datos, a, c.largo));
    }
    filas.push(fila);
  }
  return filas;
}

function valor(tipo: string, trozo: Uint8Array, v: DataView): ValorDbf {
  switch (tipo) {
    case "C":
      return windows1252.decode(trozo).replace(/\0/g, "").trim();
    case "N":
    case "F": {
      const s = latin1.decode(trozo).trim();
      if (!s || s.startsWith("*")) return null;
      const n = Number(s);
      return Number.isFinite(n) ? n : null;
    }
    case "D": {
      const s = latin1.decode(trozo).trim();
      return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
    }
    case "L":
      return /[TtYySs]/.test(String.fromCharCode(trozo[0] ?? 0));
    case "I":
      return trozo.length >= 4 ? v.getInt32(0, true) : null;
    case "Y":
      return trozo.length >= 8 ? Number(v.getBigInt64(0, true)) / 10000 : null;
    case "B":
      return trozo.length >= 8 ? v.getFloat64(0, true) : null;
    default:
      return null; // M (memo), T (fecha y hora), G… no se usan
  }
}
