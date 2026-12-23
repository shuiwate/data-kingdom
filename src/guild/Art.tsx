import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import sheet from './glyphs.svg?url'
import { regions, risk, type Word } from './world'
import { spellId, spellInk } from './spellStyle'

export function Compass({ size = 50 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
    >
      <circle cx="50" cy="50" r="39" strokeWidth="1.6" />
      <circle cx="50" cy="50" r="32" strokeDasharray="1 4" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => (
        <g key={a} transform={'rotate(' + a + ' 50 50)'}>
          <path
            d={i % 2 ? 'M42 40 50 18 58 40 50 47Z' : 'M41 41 50 2 59 41 50 49Z'}
            fill="#10223a"
            strokeWidth="1.6"
          />
          <path d={i % 2 ? 'M50 18 58 40 50 47Z' : 'M50 2 59 41 50 49Z'} fill="currentColor" />
        </g>
      ))}
      <circle cx="50" cy="50" r="9" fill="#0e263e" strokeWidth="2" />
      <path fill="currentColor" d="m50 44 5 6-5 6-5-6z" />
    </svg>
  )
}

export function Glyph({name,size=20,className}: {name:string;size?:number;className?:string}) {
  return <svg className={className} aria-hidden="true" width={size} height={size} data-symbol={name}>
    <use href={sheet + '#g-' + name} width="100%" height="100%" />
  </svg>
}

export function Rune({ word, size = 32 }: { word: Word; size?: number }) {
  const id = spellId(word)
  return <span className="g-rune" style={{ '--rune': spellInk(word),
    '--rune-dark': 'var(--g-' + id + '-dark, var(--g-rule-paper))' } as React.CSSProperties}>
    <Glyph name={id} size={size} />
  </span>
}

// A card describes the example only. Execution permission comes from the engine.
export function RiskBadge({ word }: { word: Word }) {
  const level = risk(word)
  const [symbol, label] = {
    Standard: ['risk-normal', 'Standard'],
    Caution: ['warning', 'Use care'],
    Restricted: ['chain', 'Filter required'],
    Sealed: ['lock', 'Sealed · Verify first'],
  }[level]
  return (
    <strong className="g-risk" data-risk={symbol}>
      <Glyph name={symbol} size={24} />
      {label}
    </strong>
  )
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="g-stars" aria-label={n + (n === 1 ? ' star' : ' stars')} role="img">
      {[1, 2, 3].map((i) => (
        <Glyph key={i} size={17} name={i <= n ? 'star-full' : 'star-empty'} className={i <= n ? 'earned' : ''} />
      ))}
    </span>
  )
}

export function Portrait({ region }: { region: number }) {
  return <div className={'g-portrait g-portrait-' + region} role="img" aria-label={regions[region].guard} />
}

export function Dialog({
  children,
  close,
  label,
  extra = '',
}: {
  children: ReactNode
  close: () => void
  label: string
  extra?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    dialog.showModal()
    const focus = dialog.querySelector<HTMLElement>('[data-focus]') ?? dialog.querySelector('h2')
    if (focus?.matches('h2')) focus.tabIndex = -1
    focus?.focus()
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [label])
  return (
    <dialog
      ref={ref}
      className={'g-modal ' + extra}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="g-paper">
        <button className="g-icon g-close" onClick={close} aria-label="Close">
          <X size={19} />
        </button>
        {children}
      </div>
    </dialog>
  )
}
