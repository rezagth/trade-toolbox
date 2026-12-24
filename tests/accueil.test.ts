import { existsSync, statSync } from "fs"
import { describe, expect, it } from "vitest"
import { places } from "@/components/os/accueil"
import { fond, readWall, WALLPAPERS, type WallId } from "@/lib/os/bridge"

const P = (d: string) => Object.fromEntries(places(Date.parse(d)).map((p) => [p.nom, [p.on, p.dans]]))
describe("accueil du bureau", () => {
  it("sessions : ouverture, fermeture et délai", () => { expect(P("2026-12-22T15:00:00Z")).toMatchObject({ Londres: [true, 90], "New York": [true, 360], Tokyo: [false, 540] }); expect(P("2026-07-14T07:30:00Z").Londres).toEqual([true, 480]) })
  it("le week-end et les jours fériés fixes se sautent", () => { expect(P("2026-12-18T22:00:00Z").Londres).toEqual([false, 2 * 1440 + 600]); expect(P("2026-12-24T17:00:00Z").Londres).toEqual([false, 3 * 1440 + 900]); expect(P("2026-12-25T15:00:00Z")["New York"][0]).toBe(false) })
  it("les fonds existent et le nouveau est choisi par défaut", () => { expect(readWall()).toBe("montagnes"); for (const k of Object.keys(WALLPAPERS) as WallId[]) { const i = WALLPAPERS[k].img; if (i) { expect(existsSync(`public${i}`)).toBe(true); expect(statSync(`public${i}`).size).toBeLessThan(600_000) } expect(fond(k)).toContain("gradient") } })
})
