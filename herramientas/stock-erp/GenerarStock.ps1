<#
  GenerarStock.ps1 - Genera un resumen de stock por articulo (CODI, ALMACEN, STOCK)
  a partir de STOCKS.DBF (movimientos del ERP), para el portal de distribuidores.

  Solo LEE STOCKS.DBF; escribe un archivo nuevo (por defecto TstockOlevi.dbf).

  Uso normal (almacen 11):
    powershell -ExecutionPolicy Bypass -File GenerarStock.ps1 -Stocks "D:\ERP\DADES\STOCKS.DBF" -Almacen 11 -Salida "G:\Mi unidad\Danbel Group\Olevi\DADES\TstockOlevi.dbf"

  Primera vez (calibrar signos de cada TIPO con un TstockJoan.dbf del mismo momento, almacen 1):
    ... -Referencia "D:\ERP\DADES\TstockJoan.dbf" -AlmacenReferencia 1
  Los signos se guardan en signos-stock.txt junto al script y se reutilizan.

  -Almacen 0 = suma de todos los almacenes.
#>
param(
  [Parameter(Mandatory = $true)][string]$Stocks,
  [int]$Almacen = 11,
  [string]$Salida = "TstockOlevi.dbf",
  [string]$Referencia = "",
  [int]$AlmacenReferencia = 1,
  [string]$Signos = ""
)
$ErrorActionPreference = "Stop"

$codigo = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

public static class StockErp
{
    static readonly Encoding Win = Encoding.GetEncoding(1252);

    class Campo { public string Nombre; public char Tipo; public int Pos; public int Largo; }

    static List<Campo> Cabecera(BinaryReader r, out int registros, out int largoCab, out int largoReg)
    {
        byte[] h = r.ReadBytes(32);
        registros = BitConverter.ToInt32(h, 4);
        largoCab = BitConverter.ToUInt16(h, 8);
        largoReg = BitConverter.ToUInt16(h, 10);
        var campos = new List<Campo>();
        int pos = 1;
        while (true)
        {
            byte[] f = r.ReadBytes(32);
            if (f.Length < 32 || f[0] == 0x0D) break;
            string nombre = Encoding.ASCII.GetString(f, 0, 11).Split('\0')[0].Trim().ToUpperInvariant();
            int largo = f[16];
            campos.Add(new Campo { Nombre = nombre, Tipo = (char)f[11], Pos = pos, Largo = largo });
            pos += largo;
        }
        return campos;
    }

    static Campo Buscar(List<Campo> c, string nombre)
    {
        foreach (var x in c) if (x.Nombre == nombre) return x;
        throw new Exception("Falta la columna " + nombre);
    }

    static double Numero(byte[] b, int pos, int largo)
    {
        double v = 0, div = 0; bool neg = false, hay = false;
        for (int i = pos; i < pos + largo; i++)
        {
            byte c = b[i];
            if (c >= (byte)'0' && c <= (byte)'9') { v = v * 10 + (c - '0'); hay = true; if (div > 0) div *= 10; }
            else if (c == (byte)'.') div = 1;
            else if (c == (byte)'-') neg = true;
        }
        if (!hay) return 0;
        if (div > 1) v /= div;
        return neg ? -v : v;
    }

    /// Suma CANTITAT por almacen|material y TIPO (0-9). Salta registros borrados.
    public static Dictionary<string, double[]> Sumar(string ruta)
    {
        var res = new Dictionary<string, double[]>();
        using (var fs = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1 << 20))
        using (var r = new BinaryReader(fs))
        {
            int n, lc, lr;
            var campos = Cabecera(r, out n, out lc, out lr);
            Campo alm = Buscar(campos, "ALMACEN"), mat = Buscar(campos, "MATERIAL"), tip = Buscar(campos, "TIPO"), can = Buscar(campos, "CANTITAT");
            fs.Position = lc;
            byte[] reg = new byte[lr];
            for (int i = 0; i < n; i++)
            {
                int leidos = 0;
                while (leidos < lr) { int k = fs.Read(reg, leidos, lr - leidos); if (k <= 0) break; leidos += k; }
                if (leidos < lr) break;
                if (reg[0] == (byte)'*') continue;
                string m = Win.GetString(reg, mat.Pos, mat.Largo).Trim().ToUpperInvariant();
                if (m.Length == 0) continue;
                int a = (int)Numero(reg, alm.Pos, alm.Largo);
                int t = (int)Numero(reg, tip.Pos, tip.Largo);
                if (t < 0 || t > 9) t = 0;
                string clave = a + "|" + m;
                double[] s;
                if (!res.TryGetValue(clave, out s)) { s = new double[10]; res[clave] = s; }
                s[t] += Numero(reg, can.Pos, can.Largo);
            }
        }
        return res;
    }

    /// CODI -> STOCK de un TstockJoan.dbf (para calibrar).
    public static Dictionary<string, double> LeerReferencia(string ruta, int almacen)
    {
        var res = new Dictionary<string, double>();
        using (var fs = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var r = new BinaryReader(fs))
        {
            int n, lc, lr;
            var campos = Cabecera(r, out n, out lc, out lr);
            Campo codi = Buscar(campos, "CODI"), st = Buscar(campos, "STOCK");
            Campo alm = null; foreach (var c in campos) if (c.Nombre == "ALMACEN") alm = c;
            fs.Position = lc;
            for (int i = 0; i < n; i++)
            {
                byte[] reg = r.ReadBytes(lr);
                if (reg.Length < lr) break;
                if (reg[0] == (byte)'*') continue;
                if (alm != null && almacen > 0 && (int)Numero(reg, alm.Pos, alm.Largo) != almacen) continue;
                string m = Win.GetString(reg, codi.Pos, codi.Largo).Trim().ToUpperInvariant();
                if (m.Length > 0) res[m] = Numero(reg, st.Pos, st.Largo);
            }
        }
        return res;
    }

    static double Aplicar(double[] s, int[] signo)
    {
        double v = 0; for (int t = 0; t < 10; t++) v += signo[t] * s[t]; return v;
    }

    /// Prueba todas las combinaciones de signo de los TIPO usados y devuelve la que mas coincide.
    public static int[] Calibrar(Dictionary<string, double[]> sumas, Dictionary<string, double> referencia, int almacen, out int aciertos)
    {
        var usados = new List<int>();
        var porMat = new Dictionary<string, double[]>();
        foreach (var kv in sumas)
        {
            int bar = kv.Key.IndexOf('|');
            int a = int.Parse(kv.Key.Substring(0, bar));
            if (almacen > 0 && a != almacen) continue;
            string m = kv.Key.Substring(bar + 1);
            double[] s; if (!porMat.TryGetValue(m, out s)) { s = new double[10]; porMat[m] = s; }
            for (int t = 0; t < 10; t++) { s[t] += kv.Value[t]; if (kv.Value[t] != 0 && !usados.Contains(t)) usados.Add(t); }
        }
        int[] mejor = new int[10]; for (int t = 0; t < 10; t++) mejor[t] = 1;
        aciertos = -1;
        var cero = new double[10];
        for (int mask = 0; mask < (1 << usados.Count); mask++)
        {
            int[] signo = new int[10]; for (int t = 0; t < 10; t++) signo[t] = 1;
            for (int j = 0; j < usados.Count; j++) if ((mask & (1 << j)) != 0) signo[usados[j]] = -1;
            int ok = 0;
            foreach (var kv in referencia)
            {
                double[] s; if (!porMat.TryGetValue(kv.Key, out s)) s = cero;
                if (Math.Abs(Aplicar(s, signo) - kv.Value) < 0.5) ok++;
            }
            if (ok > aciertos) { aciertos = ok; mejor = signo; }
        }
        return mejor;
    }

    /// Escribe el resumen (CODI C10, ALMACEN N4, STOCK N10) en formato dBase/FoxPro.
    public static int Escribir(string ruta, Dictionary<string, double[]> sumas, int almacen, int[] signo)
    {
        var stock = new SortedDictionary<string, double>(StringComparer.Ordinal);
        foreach (var kv in sumas)
        {
            int bar = kv.Key.IndexOf('|');
            int a = int.Parse(kv.Key.Substring(0, bar));
            if (almacen > 0 && a != almacen) continue;
            string m = kv.Key.Substring(bar + 1);
            if (m.Length > 10) m = m.Substring(0, 10);
            double v; stock.TryGetValue(m, out v);
            stock[m] = v + Aplicar(kv.Value, signo);
        }
        string[] nombres = { "CODI", "ALMACEN", "STOCK" };
        char[] tipos = { 'C', 'N', 'N' };
        int[] largos = { 10, 4, 10 };
        int largoReg = 1 + 10 + 4 + 10;
        int largoCab = 32 + 32 * nombres.Length + 1;
        string tmp = ruta + ".tmp";
        using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write))
        using (var w = new BinaryWriter(fs))
        {
            var hoy = DateTime.Today;
            w.Write((byte)0x03); w.Write((byte)(hoy.Year - 1900)); w.Write((byte)hoy.Month); w.Write((byte)hoy.Day);
            w.Write(stock.Count); w.Write((ushort)largoCab); w.Write((ushort)largoReg);
            w.Write(new byte[17]); w.Write((byte)0x03); w.Write(new byte[2]);
            for (int i = 0; i < nombres.Length; i++)
            {
                byte[] f = new byte[32];
                Encoding.ASCII.GetBytes(nombres[i]).CopyTo(f, 0);
                f[11] = (byte)tipos[i]; f[16] = (byte)largos[i];
                w.Write(f);
            }
            w.Write((byte)0x0D);
            foreach (var kv in stock)
            {
                w.Write((byte)' ');
                w.Write(Win.GetBytes(kv.Key.PadRight(10)));
                w.Write(Encoding.ASCII.GetBytes(Math.Max(almacen, 0).ToString().PadLeft(4)));
                string n = ((long)Math.Round(kv.Value)).ToString();
                if (n.Length > 10) n = n.Substring(0, 10);
                w.Write(Encoding.ASCII.GetBytes(n.PadLeft(10)));
            }
            w.Write((byte)0x1A);
        }
        if (File.Exists(ruta)) File.Delete(ruta);
        File.Move(tmp, ruta);
        return stock.Count;
    }
}
'@

if (-not ("StockErp" -as [type])) { Add-Type -TypeDefinition $codigo -Language CSharp }

$archivoSignos = Join-Path $PSScriptRoot "signos-stock.txt"
function Leer-Signos([string]$texto) {
  $s = @(1,1,1,1,1,1,1,1,1,1)
  foreach ($p in ($texto -split '[,;\s]+' | Where-Object { $_ })) {
    if ($p -match '^(\d)=([+-])$') { $s[[int]$matches[1]] = $(if ($matches[2] -eq '-') { -1 } else { 1 }) }
  }
  return [int[]]$s
}
function Texto-Signos([int[]]$s) { (0..9 | ForEach-Object { "$_=$(if ($s[$_] -lt 0) { '-' } else { '+' })" }) -join ',' }

$inicio = Get-Date
Write-Host "Leyendo $Stocks ..."
$sumas = [StockErp]::Sumar($Stocks)
Write-Host ("  {0} combinaciones almacen/articulo en {1:n0} s" -f $sumas.Count, ((Get-Date) - $inicio).TotalSeconds)

if ($Referencia) {
  $ref = [StockErp]::LeerReferencia($Referencia, $AlmacenReferencia)
  $aciertos = 0
  $signo = [StockErp]::Calibrar($sumas, $ref, $AlmacenReferencia, [ref]$aciertos)
  $txt = Texto-Signos $signo
  Set-Content -Path $archivoSignos -Value $txt -Encoding ASCII
  Write-Host ("Calibrado con {0}: {1} de {2} articulos coinciden ({3:p1}). Signos: {4}" -f $Referencia, $aciertos, $ref.Count, ($aciertos / [math]::Max(1, $ref.Count)), $txt)
} elseif ($Signos) {
  $signo = Leer-Signos $Signos
} elseif (Test-Path $archivoSignos) {
  $signo = Leer-Signos (Get-Content $archivoSignos -Raw)
} else {
  $signo = Leer-Signos ""
  Write-Warning "Sin calibrar: se suman todas las cantidades tal cual. Ejecuta una vez con -Referencia TstockJoan.dbf."
}

$n = [StockErp]::Escribir($Salida, $sumas, $Almacen, $signo)
Write-Host ("Escrito {0}: {1} articulos del almacen {2} en {3:n0} s" -f $Salida, $n, $(if ($Almacen -gt 0) { $Almacen } else { 'todos' }), ((Get-Date) - $inicio).TotalSeconds)
