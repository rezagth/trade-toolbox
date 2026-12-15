import "server-only"
import * as XLSX from "xlsx"
import { cached } from "./sources"
import { yahooLast } from "./market"
import { erpView, parseErpRows, type ErpRow } from "./index-val-calc"

const URL_ERP = "https://pages.stern.nyu.edu/~adamodar/pc/implprem/ERPbymonth.xlsx"

async function erpRows(): Promise<ErpRow[]> {
  const res = await fetch(URL_ERP, { headers: { "User-Agent": "TradeToolbox" }, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`NYU ${res.status}`)
  // Le classeur est au calendrier 1904 : cellDates laisse SheetJS convertir correctement
  const wb = XLSX.read(new Uint8Array(await res.arrayBuffer()), { type: "array", cellDates: true })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return parseErpRows(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true }))
}

/** Prime de risque implicite du S&P 500 (mise à jour mensuelle) et estimation au cours du jour. */
export async function getIndexValuation() {
  const [rows, last] = await Promise.all([
    cached("nyu", "erp-monthly", 24 * 3_600_000, erpRows, { valid: (v) => v.length > 100 }),
    yahooLast("^GSPC").catch(() => null),
  ])
  const v = erpView(rows, last?.price ?? null)
  if (!v) throw new Error("Prime de risque indisponible")
  return { ...v, spxNow: last?.price ?? null, source: "Aswath Damodaran (NYU Stern), prime de risque implicite mensuelle" }
}
