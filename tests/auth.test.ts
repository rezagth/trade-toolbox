import { describe, expect, it, vi } from "vitest"

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }))

const load = async () => import("@/lib/auth")

describe("sessions signées", () => {
  it("accepte une session signée par le serveur", async () => {
    const { createSessionValue, parseSessionValue } = await load()
    const v = createSessionValue({ userId: "u1", username: "reza" })
    expect(parseSessionValue(v)).toEqual({ userId: "u1", username: "reza" })
  })

  it("refuse l'ancien cookie non signé « id|nom »", async () => {
    const { parseSessionValue } = await load()
    expect(parseSessionValue("u1|reza")).toBeNull()
    expect(parseSessionValue(encodeURIComponent("u1|reza"))).toBeNull()
  })

  it("refuse une signature modifiée ou une charge falsifiée", async () => {
    const { createSessionValue, parseSessionValue } = await load()
    const [payload, sig] = createSessionValue({ userId: "u1", username: "reza" }).split(".")
    const forged = Buffer.from(JSON.stringify({ userId: "admin", username: "x", exp: 9e9 })).toString("base64url")
    expect(parseSessionValue(`${forged}.${sig}`)).toBeNull()
    expect(parseSessionValue(`${payload}.${sig.slice(0, -2)}AA`)).toBeNull()
  })

  it("refuse une session expirée", async () => {
    const { createSessionValue, parseSessionValue, SESSION_MAX_AGE_S } = await load()
    const v = createSessionValue({ userId: "u1", username: "reza" }, 0)
    expect(parseSessionValue(v, (SESSION_MAX_AGE_S + 1) * 1000)).toBeNull()
  })
})
