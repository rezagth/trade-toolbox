/** Mémoire locale (IndexedDB) : footprint et signaux restent sur l'ordinateur, rien ne part sur un serveur. */
import type { Barre, Cellule } from "./calculs"

let base: Promise<IDBDatabase | null> | null = null
function ouvre(): Promise<IDBDatabase | null> {
  return (base ??= new Promise((ok) => {
    try {
      const r = indexedDB.open("orderflow", 1)
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("barres", { keyPath: ["m", "t"] }); d.createObjectStore("signaux", { keyPath: "id" }).createIndex("t", "t") }
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null)
    } catch { ok(null) }
  }))
}
const fait = (tx: IDBTransaction) => new Promise<void>((ok) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => ok() })
type BarreStock = Omit<Barre, "cel"> & { m: string; cel: number[] }

export async function rangeBarres(m: string, bs: Barre[]) {
  const d = await ouvre(); if (!d || !bs.length) return
  const tx = d.transaction("barres", "readwrite"), s = tx.objectStore("barres")
  for (const b of bs) { const cel: number[] = []; for (const [i, c] of b.cel) cel.push(i, Math.round(c[0]), Math.round(c[1])); s.put({ ...b, m, cel } satisfies BarreStock) }
  await fait(tx)
}
export async function litBarres(m: string, depuis: number): Promise<Barre[]> {
  const d = await ouvre(); if (!d) return []
  return new Promise((ok) => {
    const r = d.transaction("barres").objectStore("barres").getAll(IDBKeyRange.bound([m, depuis], [m, Infinity]))
    r.onsuccess = () => ok((r.result as BarreStock[]).map(({ m: _m, cel, ...b }) => { const c = new Map<number, Cellule>(); for (let i = 0; i < cel.length; i += 3) c.set(cel[i], [cel[i + 1], cel[i + 2]]); return { ...b, cel: c } })); r.onerror = () => ok([])
  })
}
export async function rangeSignaux(l: { id: string; t: number }[]) { const d = await ouvre(); if (!d || !l.length) return; const tx = d.transaction("signaux", "readwrite"); for (const x of l) tx.objectStore("signaux").put(x); await fait(tx) }
export async function litSignaux<T>(depuis: number): Promise<T[]> { const d = await ouvre(); if (!d) return []; return new Promise((ok) => { const r = d.transaction("signaux").objectStore("signaux").index("t").getAll(IDBKeyRange.lowerBound(depuis)); r.onsuccess = () => ok(r.result as T[]); r.onerror = () => ok([]) }) }
/** Le footprint est gardé 5 jours ; les signaux 120 jours, pour mesurer ce qu'ils valent. */
export async function menage(maintenant: number) {
  const d = await ouvre(); if (!d) return
  const tx = d.transaction(["barres", "signaux"], "readwrite"), b = tx.objectStore("barres").openCursor()
  b.onsuccess = () => { const c = b.result; if (!c) return; if ((c.value as BarreStock).t < maintenant - 5 * 86_400_000) c.delete(); c.continue() }
  const s = tx.objectStore("signaux").index("t").openCursor(IDBKeyRange.upperBound(maintenant - 120 * 86_400_000)); s.onsuccess = () => { const c = s.result; if (c) { c.delete(); c.continue() } }
  await fait(tx)
}
