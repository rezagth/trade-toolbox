import { Header } from "@/components/smc/header"

export default function CheatsheetLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        showNewSetup={false}
        showBack={true}
        variant="tool"
        title="Anti-Sèche ICT/SMC"
        subtitle="Patterns & Concepts"
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">{children}</main>
      </div>
    </div>
  )
}
