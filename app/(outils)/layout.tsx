/** Outils affichés dans un panneau du terminal (SMT, carte de liquidité, simulateur, antisèche ICT) : pas de barre latérale. */
export default function OutilsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <main className="dark min-h-screen overflow-auto bg-background text-foreground">{children}</main>
}
