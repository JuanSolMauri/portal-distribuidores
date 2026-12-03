import "server-only";
import { createSign } from "node:crypto";

/**
 * Acceso de solo lectura a Google Drive con una cuenta de servicio.
 * La carpeta raíz se comparte (como lector) con el email de la cuenta de servicio.
 *   GOOGLE_SERVICE_ACCOUNT_JSON  contenido del archivo JSON de la clave
 *   DRIVE_CARPETA_RAIZ           id de la carpeta (lo que va después de /folders/ en la dirección)
 */

const API = "https://www.googleapis.com/drive/v3";
export const CARPETA = "application/vnd.google-apps.folder";

export interface ArchivoDrive {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
}

/** Documentos de Google: se exportan a un formato que se pueda descargar. */
export const EXPORTAR: Record<string, { mime: string; ext: string }> = {
  "application/vnd.google-apps.presentation": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.document": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.drawing": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.spreadsheet": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: "xlsx",
  },
};

export function configuracionDrive(): { ok: true; raiz: string; email: string } | { ok: false; falta: string[] } {
  const falta: string[] = [];
  const raiz = process.env.DRIVE_CARPETA_RAIZ?.trim();
  if (!raiz) falta.push("DRIVE_CARPETA_RAIZ");
  const cuenta = leerCuenta();
  if (!cuenta) falta.push("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (falta.length || !raiz || !cuenta) return { ok: false, falta };
  return { ok: true, raiz, email: cuenta.client_email };
}

function leerCuenta(): { client_email: string; private_key: string } | null {
  try {
    const c = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "");
    return c?.client_email && c?.private_key ? c : null;
  } catch {
    return null;
  }
}

let cache: { token: string; caduca: number } | null = null;

async function token(): Promise<string> {
  if (cache && cache.caduca > Date.now() + 60_000) return cache.token;
  const cuenta = leerCuenta();
  if (!cuenta) throw new Error("Falta la clave de Google (GOOGLE_SERVICE_ACCOUNT_JSON).");

  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: cuenta.client_email,
    scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: ahora,
    exp: ahora + 3600,
  })}`;
  const firma = createSign("RSA-SHA256").update(cuerpo).sign(cuenta.private_key).toString("base64url");

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cuerpo}.${firma}` }),
  });
  if (!r.ok) throw new Error(`Google no aceptó la clave (${r.status}): ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cache = { token: j.access_token, caduca: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function pedir(url: string): Promise<Response> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await token()}` } });
  if (!r.ok) {
    const texto = (await r.text()).slice(0, 300);
    if (r.status === 404) throw new Error("Drive no encuentra el archivo o la carpeta. ¿Está compartida con la cuenta de servicio?");
    throw new Error(`Error de Google Drive (${r.status}): ${texto}`);
  }
  return r;
}

/** Hijos directos de una carpeta (sin papelera). */
export async function listarCarpeta(id: string): Promise<ArchivoDrive[]> {
  const salida: ArchivoDrive[] = [];
  let pagina: string | undefined;
  do {
    const q = new URLSearchParams({
      q: `'${id.replace(/'/g, "\\'")}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType, modifiedTime, size)",
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pagina) q.set("pageToken", pagina);
    const j = (await (await pedir(`${API}/files?${q}`)).json()) as { files: ArchivoDrive[]; nextPageToken?: string };
    salida.push(...j.files);
    pagina = j.nextPageToken;
  } while (pagina);
  return salida;
}

/** Todos los archivos dentro de una carpeta, incluidas sus subcarpetas. */
export async function listarArchivos(id: string): Promise<ArchivoDrive[]> {
  const hijos = await listarCarpeta(id);
  const archivos = hijos.filter((h) => h.mimeType !== CARPETA);
  for (const sub of hijos.filter((h) => h.mimeType === CARPETA)) archivos.push(...(await listarArchivos(sub.id)));
  return archivos;
}

/** Contenido de un archivo; los documentos de Google se exportan (PDF o Excel). */
export async function descargar(id: string, mimeType: string): Promise<{ datos: ArrayBuffer; mime: string }> {
  const exp = EXPORTAR[mimeType];
  const url = exp
    ? `${API}/files/${encodeURIComponent(id)}/export?mimeType=${encodeURIComponent(exp.mime)}`
    : `${API}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`;
  const r = await pedir(url);
  return { datos: await r.arrayBuffer(), mime: exp?.mime ?? (r.headers.get("content-type") || mimeType) };
}
