import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ImmobilierApp } from "@/components/invest/immobilier"
import { PatrimoineApp } from "@/components/invest/patrimoine"
import { RachatApp } from "@/components/invest/rachat"

const APPS = { rachat: { nom: "Rachat", App: RachatApp }, immobilier: { nom: "Immobilier", App: ImmobilierApp }, patrimoine: { nom: "Patrimoine", App: PatrimoineApp } }
type Props = { params: Promise<{ app: string }> }
const trouve = async (p: Props["params"]) => { const { app } = await p; return Object.hasOwn(APPS, app) ? APPS[app as keyof typeof APPS] : null }

export async function generateMetadata({ params }: Props): Promise<Metadata> { const a = await trouve(params); return { title: a ? `${a.nom} · Investissement` : "Investissement" } }
export default async function Page({ params }: Props) { const a = await trouve(params); if (!a) notFound(); return <a.App /> }
