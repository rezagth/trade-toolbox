import { describe, expect, it } from "vitest"
import { apprend, calcule, standard, valeurDe, type CompteT, type TradeV } from "@/lib/decision/taille"

const T = (symbol: string, volume: number, move: number, profit: number, accountId = "a"): TradeV => ({ accountId, symbol, volume, openPrice: 1000, closePrice: 1000 + move, profit })
const C = (p: Partial<CompteT> = {}): CompteT => ({ id: "a", nom: "Bootcamp", solde: 5000, taille: 5000, marge: 250, jour: null, objectif: 300, valeur: { v: 100, origine: "standard", n: 0 }, ...p })

describe("valeur d'un lot", () => {
  it("se lit dans les trades, gagnants ou perdants, quel que soit le nom du marché", () => { expect(apprend([T("US100.cash", 2, 10, 20), T("NAS100", 1, -5, -5), T("NAS100", 1, 5, -5), T("XAUUSD", 1, 5, 500)], "NAS100")).toEqual({ v: 1, n: 3 }); expect(apprend([T("XAUUSDm", 0.1, 3, 30)], "XAUUSD")!.v).toBeCloseTo(100) })
  it("se tait si les trades se contredisent ou n'ont pas bougé", () => { expect(apprend([T("NAS100", 1, 5, 5), T("NAS100", 1, 5, 50), T("NAS100", 1, 5, 500)], "NAS100")).toBeNull(); expect(apprend([T("NAS100", 1, 0, 0), T("NAS100", 0, 4, 4)], "NAS100")).toBeNull() })
  it("ordre : saisie, trades du même compte, standard, sinon inconnu", () => { const t = [T("XAUUSD", 1, 1, 10)]; expect(valeurDe(t, "a", "XAUUSD", 4300, { "a|XAUUSD": 50 })).toMatchObject({ v: 50, origine: "saisie" }); expect(valeurDe(t, "a", "XAUUSD", 4300, {})).toMatchObject({ v: 10, origine: "trades" }); expect(valeurDe(t, "b", "XAUUSD", 4300, {})).toMatchObject({ v: 100, origine: "standard" }); expect(valeurDe(t, "b", "NAS100", 25000, {})).toBeNull() })
  it("forex", () => { expect(standard("EURUSD", 1.1)).toBe(100000); expect(standard("USDJPY", 150)).toBeCloseTo(666.67, 1); expect(standard("USDJPY", null)).toBeNull(); expect(standard("EURGBP", 0.86)).toBeNull(); expect(standard("US500", 6900)).toBeNull() })
})
describe("taille", () => {
  it("risque du plan, arrondi vers le bas", () => { const t = calcule(C(), 12, 1)!; expect(t.lots).toBe(0.04); expect(t.perte).toBeCloseTo(48); expect(t.vise).toBe(50); expect(t.niveau).toBe("ok"); expect(t.resteApres).toBeCloseTo(202); expect(calcule(C({ valeur: { v: 100000, origine: "standard", n: 0 } }), 0.001, 1)!.lots).toBe(0.5) })
  it("après une baisse, le risque se calcule sur le solde ; après un gain, sur la taille de départ", () => { expect(calcule(C({ solde: 4800, marge: 200 }), 1, 1)!.vise).toBe(48); expect(calcule(C({ solde: 5200, marge: 450 }), 1, 1)!.vise).toBe(50) })
  it("prévient avant de perdre le compte ou la journée", () => {
    expect(calcule(C({ marge: 45 }), 5, 1)).toMatchObject({ niveau: "danger" }); expect(calcule(C({ marge: 120 }), 5, 1)!.niveau).toBe("attention"); expect(calcule(C({ marge: -3 }), 5, 1)!.dit).toMatch(/déjà atteinte/)
    expect(calcule(C({ marge: 5000, jour: 40 }), 5, 1)!.niveau).toBe("danger"); expect(calcule(C({ marge: 5000, jour: 80 }), 5, 1)!.dit).toMatch(/dernier/); expect(calcule(C({ marge: 5000, jour: 250 }), 5, 1)!.niveau).toBe("ok")
  })
  it("stop trop large, valeur inconnue, distance nulle", () => { expect(calcule(C(), 80, 1)).toMatchObject({ niveau: "trop", lots: 0 }); expect(calcule(C({ valeur: null }), 5, 1)).toBeNull(); expect(calcule(C(), 0, 1)).toBeNull() })
})
