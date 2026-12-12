/** Afișează regulament.md. Fișierul folosește doar titluri (#, ##), liste cu „-” și paragrafe. */
export default function Regulament({ markdown }: { markdown: string }) {
  const blocks = markdown.trim().split(/\n\s*\n/)
  return (
    <div className="space-y-3 leading-relaxed">
      {blocks.map((block, i) => {
        if (block.startsWith('## ')) return <h3 key={i} className="pt-3 text-lg font-bold">{block.slice(3)}</h3>
        if (block.startsWith('# ')) return null // titlul e deja pe pagină
        if (block.startsWith('- ')) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-6">
              {block.split('\n').map((line) => <li key={line}>{line.replace(/^- /, '')}</li>)}
            </ul>
          )
        }
        return <p key={i}>{block}</p>
      })}
    </div>
  )
}
