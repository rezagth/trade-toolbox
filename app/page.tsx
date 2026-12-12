import { redirect } from "next/navigation"

/** Tout passe par le terminal. */
export default function Home() {
  redirect("/terminal")
}
