const PAGINA = 1000; // máximo de filas por petición en Supabase

/** Lee todas las filas de una consulta ordenada, página a página. */
export async function leerTodas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const salida: T[] = [];
  for (let i = 0; ; i += PAGINA) {
    const { data, error } = await pedir(i, i + PAGINA - 1);
    if (error) throw new Error(error.message);
    const filas = (data ?? []) as T[];
    salida.push(...filas);
    if (filas.length < PAGINA) return salida;
  }
}
