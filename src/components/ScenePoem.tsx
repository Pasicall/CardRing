import type { CSSProperties } from "react"
import "./ScenePoem.css"

export type Poem = { title: string; body: string[]; credit: string }

export default function ScenePoem({ cardId, poem }: { cardId: string; poem: Poem }) {
  return (
    <section className="scene-poem" data-card-id={cardId}>
      <h2 className="scene-poem-title" style={{ "--line-index": 0 } as CSSProperties}>{poem.title}</h2>
      {poem.body.map((line, index) => (
        <p key={index} style={{ "--line-index": index + 1 } as CSSProperties}>{line}</p>
      ))}
      <p className="scene-poem-credit" style={{ "--line-index": poem.body.length + 1 } as CSSProperties}>{poem.credit}</p>
    </section>
  )
}
