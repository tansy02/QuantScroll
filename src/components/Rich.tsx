import katex from 'katex'
import { Fragment, memo, useContext, useState, type ReactNode } from 'react'
import type { Block } from '../content/schema'
import { EPISTEMIC } from '../content/schema'
import { homeTerms, termById, termMatcher } from '../content/glossary-index'
import { findTerms } from '../lib/terms'
import { TermScopeCtx, useGlossaryOptional } from '../state/glossary'

const cache = new Map<string, string>()

export function texToHtml(tex: string, display = false): string {
  const key = (display ? 'D' : 'I') + tex
  let html = cache.get(key)
  if (!html) {
    html = katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore', output: 'html' })
    cache.set(key, html)
  }
  return html
}

export const Tex = memo(function Tex({ tex, display = false }: { tex: string; display?: boolean }) {
  return <span className={display ? 'block' : undefined} dangerouslySetInnerHTML={{ __html: texToHtml(tex, display) }} />
})

const TOKEN = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\*\*[^*]+?\*\*|\*[^*\s][^*]*?\*|`[^`]+?`)/g

/** A tappable glossary term: dotted underline, opens the definition pop-up. */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const g = useGlossaryOptional()
  if (!g) return <>{children}</>
  return (
    <span
      role="button"
      tabIndex={0}
      className="term"
      aria-label={`${typeof children === 'string' ? children : termById[id].term}: show definition`}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        g.show(id)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          g.show(id)
        }
      }}
    >
      {children}
    </span>
  )
}

/** Inline rich text: $math$, $$display$$, **bold**, *italic*, `code`. Use \$ for a literal dollar. */
export function Md({ md }: { md: string }) {
  const scope = useContext(TermScopeCtx)
  const g = useGlossaryOptional()
  const src = md.replace(/\\\$/g, '\u0000')
  const parts = src.split(TOKEN)
  // link only the first mention of each term in this piece of text, to keep cards calm
  const used = new Set<string>(scope.concept ? homeTerms[scope.concept] : undefined)
  if (scope.exclude) used.add(scope.exclude)
  const linkOn = scope.links && !!g
  const text = (s: string, key: string): ReactNode => {
    if (!linkOn) return s
    const hits = findTerms(s, termMatcher).filter((h) => !used.has(h.id) && (used.add(h.id), true))
    if (!hits.length) return s
    const out: ReactNode[] = []
    let at = 0
    hits.forEach((h, j) => {
      if (h.start > at) out.push(s.slice(at, h.start))
      out.push(
        <Term key={key + '-' + j} id={h.id}>
          {s.slice(h.start, h.end)}
        </Term>,
      )
      at = h.end
    })
    if (at < s.length) out.push(s.slice(at))
    return out
  }
  return (
    <>
      {parts.map((p, i) => {
        if (!p) return null
        const lit = (s: string) => s.replace(/\u0000/g, '$')
        if (p.startsWith('$$')) return <Tex key={i} tex={lit(p.slice(2, -2))} display />
        if (p.startsWith('$') && p.length > 2) return <Tex key={i} tex={lit(p.slice(1, -1))} />
        if (p.startsWith('**')) return <strong key={i}>{text(lit(p.slice(2, -2)), 'b' + i)}</strong>
        if (p.startsWith('`')) return <code key={i}>{lit(p.slice(1, -1))}</code>
        if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{text(lit(p.slice(1, -1)), 'i' + i)}</em>
        return <Fragment key={i}>{text(lit(p), 't' + i)}</Fragment>
      })}
    </>
  )
}

export function EpistemicTag({ kind, compact = false }: { kind: keyof typeof EPISTEMIC; compact?: boolean }) {
  const e = EPISTEMIC[kind]
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted" title={e.blurb}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: e.color }} aria-hidden />
      {compact ? e.label.split(' ').slice(-1)[0] : e.label}
    </span>
  )
}

function CodeBlock({ code, caption }: { code: string; caption?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <figure className="my-4 overflow-hidden rounded-xl border border-line bg-[#0b0e12]">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5 text-[13px] text-faint">
        <span>Python</span>
        <button
          className="rounded px-2 py-0.5 text-muted hover:bg-raised hover:text-ink"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code)
              setCopied(true)
              setTimeout(() => setCopied(false), 1400)
            } catch {
              /* clipboard may be blocked in a sandboxed frame */
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="thin-scroll overflow-x-auto p-3 font-mono text-[13px] leading-relaxed text-[#cfd6de]">
        <code>{code.trim()}</code>
      </pre>
      {caption && (
        <figcaption className="border-t border-line px-3 py-2 text-[13px] text-muted">
          <Md md={caption} />
        </figcaption>
      )}
    </figure>
  )
}

export function Blocks({ blocks }: { blocks: Block[] }): ReactNode {
  return (
    <div className="prose-q text-[16px] leading-[1.65] text-[#d6dbe1]">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'p':
            return (
              <p key={i}>
                <Md md={b.md} />
              </p>
            )
          case 'math':
            return (
              <div key={i} className="math-block my-3 rounded-xl bg-surface px-3 py-2">
                <Tex tex={b.tex} display />
                {b.caption && (
                  <div className="pb-1 text-[13px] text-muted">
                    <Md md={b.caption} />
                  </div>
                )}
              </div>
            )
          case 'note':
            return (
              <aside key={i} className="my-4 rounded-xl border border-line bg-surface p-3.5">
                <div className="mb-1">
                  <EpistemicTag kind={b.kind} />
                </div>
                <div className="text-[15px]">
                  <Md md={b.md} />
                </div>
              </aside>
            )
          case 'list': {
            const L = b.ordered ? 'ol' : 'ul'
            return (
              <L key={i} className={`mb-3 space-y-1.5 pl-5 ${b.ordered ? 'list-decimal' : 'list-disc'} marker:text-faint`}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    <Md md={it} />
                  </li>
                ))}
              </L>
            )
          }
          case 'code':
            return <CodeBlock key={i} code={b.code} caption={b.caption} />
          case 'table':
            return (
              <div key={i} className="thin-scroll my-4 overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-collapse text-[14px]">
                  <thead>
                    <tr className="bg-raised text-left">
                      {b.head.map((h, j) => (
                        <th key={j} className="px-3 py-2 font-semibold text-ink">
                          <Md md={h} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j} className="border-t border-line align-top">
                        {r.map((c, k) => (
                          <td key={k} className={`px-3 py-2 ${k === 0 ? 'font-medium text-ink' : ''}`}>
                            <Md md={c} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          case 'steps':
            return (
              <ol key={i} className="my-4 space-y-3">
                {b.items.map((s, j) => (
                  <li key={j} className="flex gap-3">
                    <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-raised text-[13px] font-semibold text-accent">{j + 1}</span>
                    <div>
                      <div className="font-semibold text-ink">{s.title}</div>
                      <Md md={s.md} />
                    </div>
                  </li>
                ))}
              </ol>
            )
        }
      })}
    </div>
  )
}
