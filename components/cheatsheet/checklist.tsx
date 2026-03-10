import { CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface ChecklistItem {
  label: string
  note?: string
}

interface ChecklistProps {
  items: ChecklistItem[]
  title?: string
  className?: string
}

export function Checklist({ items, title = "Checklist rapide", className }: ChecklistProps) {
  return (
    <div className={cn("rounded-xl border border-success/20 bg-success/5 p-4", className)}>
      <h3 className="mb-3 text-sm font-semibold text-success">{title}</h3>
      <ul className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-success" />
            <div>
              <span className="text-sm font-medium text-foreground">{item.label}</span>
              {item.note && (
                <p className="text-xs text-muted-foreground">{item.note}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
