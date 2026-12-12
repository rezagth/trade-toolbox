"use client"

/** Outils de méthode ICT/SMC repris de l'ancienne application, affichés dans le panneau. */
export function ToolFrame({ src, title }: { src: string; title: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 480 }}>
      <div className="t-bar"><span className="t-muted">{title}</span><a className="t-btn" href={src} target="_blank" rel="noreferrer">Ouvrir en grand</a></div>
      <iframe src={src} title={title} style={{ flex: 1, width: "100%", border: 0, background: "var(--t-bg, #0b0f17)" }} />
    </div>
  )
}
