import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  List,
  Map as MapIcon,
  Crown,
  LockKeyhole,
  RotateCcw,
  Star,
  Swords,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Compass, Dialog, Portrait, Rune, Stars } from './Art'
import { catalogMain as mainSpells, missions, regions, regionOf, spell, gate, mapAt, num, isBoss } from './world'
import { next, sum, useGuild } from './state'
import { silence } from './sound'
import { spellInk } from './spellStyle'

const story = [
  ['Night of the Blight', 'Overnight, the blight erased every name in the village and darkened the star trail to the capital.'],
  ['A Letter from Milo', '“Every line of SQL you write is a spell. Find the names still hidden in the data.”'],
  ['Your First Spell', 'Cast Reveal (SELECT) to find the names and Trace (FROM) to choose the village roster, then light your first star.'],
]
function Corners() {
  return ['nw', 'ne', 'sw', 'se'].map(side => (
    <svg key={side} className={'g-corner ' + side} aria-hidden="true" width="48" height="48"
      viewBox="0 0 48 48" fill="none" stroke="currentColor">
      <path d="M1 47V1H47L37 6H15L6 15V37Z" fill="currentColor" />
      <path d="M11 34Q17 21 29 17T41 10M34 11Q21 17 17 29T10 41M12 12L25 25" />
      <path d="M25 25L33 28L39 39L28 33Z" fill="currentColor" />
      <circle cx="6" cy="6" r="2.5" fill="var(--g-foil-ink)" />
    </svg>
  ))
}

export function Cover() {
  const { book, update, cue, reset } = useGuild()
  const [step, setStep] = useState(-1)
  const [active, select] = useState(-1)
  const [pin, pinRune] = useState(-1)
  const focused = mainSpells[active] ?? mainSpells[pin]
  const navigate = useNavigate()
  const id = next(book)
  const stars = sum(book.best)
  const returning = book.started || stars > 0 || Object.keys(book.drafts).length > 0
  const complete = book.best.every(Boolean)
  function start() {
    cue('page')
    update((b) => ({ ...b, started: true }))
    navigate(mapAt(id))
  }
  return (
    <div className="g-stage">
      <div className="g-title">
        <Corners />
        {returning && <span className="g-ribbon">Last<br />{num(book.current)}</span>}
        <div className="g-emblem">
          <Compass size={74} />
        </div>
        <div className="g-flourish">
          <span />
          SQL Adventurers’ Guild
          <span />
        </div>
        <h1>Data Kingdom</h1>
        <p className="g-tagline">Cast SQL spells. Rekindle the stars.</p>
        {returning && (
          <div className="g-saved">
            <strong>{complete ? 'All 12 trials complete' : regions[regionOf(id)].name + ' · ' + num(id) + ' ' + missions[id].title}</strong>
            <span>{stars} {stars === 1 ? 'star' : 'stars'} · Last spell · {spell(book.last)[1]}</span>
          </div>
        )}
        <button
          className="g-gold g-start"
          onClick={() => {
            // The first gesture already starts the overture, even when it is this click.
            if (returning) start()
            else {
              setStep(0)
              cue('page')
            }
          }}
        >
          <BookOpen size={23} />
          {complete ? 'Revisit the Star Map' : returning ? 'Continue' : 'Open the Grimoire'}
          <ChevronRight size={21} />
        </button>

        <div className="g-example" role="group" aria-label="Mirror example">
          <small>Spell<br />Mirror</small>
          <span>Reveal</span><code><b>SELECT</b> name</code>
          <span>Trace</span><code><b>FROM</b> villagers</code>
        </div>
        <div className="g-sigils" role="group" aria-label="Six core spells" onMouseLeave={() => select(-1)}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              pinRune(-1)
              select(-1)
            }
          }}>
          {mainSpells.map(([key, name], i) => (
            <button
              key={key}
              aria-label={name + ' ' + key}
              aria-pressed={pin === i}
              onMouseEnter={() => select(i)}
              onFocus={() => select(i)}
              onBlur={() => select(-1)}
              onClick={() => {
                pinRune(pin === i ? -1 : i)
                select(-1)
                cue('note')
              }}
            >
              <Rune word={key} />
            </button>
          ))}
        </div>
        <div className="g-sigil-info" aria-live="polite">
          {focused ? (
            <>
              <strong style={{ color: spellInk(focused[0]) }}>
                {focused[1]} · {focused[0]}
              </strong>{' '}
              {focused[3]}
            </>
          ) : (
            <div className="g-flourish">
              <span />Core Spells<span />
            </div>
          )}
        </div>
        {returning && (
          <button className="g-restart" onClick={reset}>
            <RotateCcw size={14} />Start over
          </button>
        )}
      </div>
      {step === 0 && <span className="g-dust" aria-hidden="true" />}
      {step >= 0 && (
        <Dialog label="Prologue" extra="g-story" close={() => setStep(-1)}>
          <div className={'g-scene scene-' + step} />
          <div aria-live="polite" aria-atomic="true">
            <small>Prologue · {step + 1} / 3</small>
            <h2>{story[step][0]}</h2>
            <p>{story[step][1]}</p>
          </div>
          {step === 2 && <pre>SELECT name FROM villagers;</pre>}
          <button
            data-focus
            className="g-dark"
            onClick={
              step === 2
                ? start
                : () => {
                    cue('page')
                    setStep(step + 1)
                  }
            }
          >
            {step === 2 ? 'Explore the Star Map' : 'Next page'}
            <ArrowRight size={17} />
          </button>
          <button className="g-link" onClick={start}>Skip prologue</button>
        </Dialog>
      )}
    </div>
  )
}

// Coordinates use the same percentage space for the engraved route and the buttons.
const points = [
  [10, 75], [22, 62], [12, 44], [27, 33],
  [39, 18], [43, 48], [57, 66],
  [62, 38], [72, 21], [86, 15], [90, 42], [84, 78],
]
const mobilePoints = [27, 60, 74, 42, 24, 54, 75, 45, 23, 55, 73, 36].map((x, i) => [x, 9 + i * 7.4])
const compactQuery = matchMedia('(max-width: 900px), (max-height: 520px)')
function observeViewport(notify: () => void) {
  compactQuery.addEventListener('change', notify)
  return () => compactQuery.removeEventListener('change', notify)
}

function Track({ mobile, unlocked, won }: { mobile: boolean; unlocked: number; won?: number }) {
  const coords = mobile ? mobilePoints : points
  return (
    <svg className="g-track" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {coords.slice(1).map(([x, y], i) => {
        const [a, b] = coords[i]
        const d = 'M' + a + ' ' + b + ' Q' + (a + x) / 2 + ' ' + (mobile ? y : b) + ' ' + x + ' ' + y
        return (
          <g key={i}>
            <path className="g-route-shadow" d={d} vectorEffect="non-scaling-stroke" />
            <path className={i < unlocked ? (i === won ? 'lit g-unlock' : 'lit') : 'g-dotted'}
              d={d} vectorEffect="non-scaling-stroke" pathLength={i === won ? 1 : undefined} />
          </g>
        )
      })}
    </svg>
  )
}

const prerequisite = (i: number) => 'Clear Trial ' + num(i - 1) + ' “' + missions[i - 1].title + '” first'
function nodeAt(el: HTMLElement, i: number) {
  return el.querySelector<HTMLButtonElement>('[data-node="' + i + '"]')!
}

function MissionScroll({ id, blocked, choose, enter }: {
  id: number
  blocked?: number
  choose: (index: number) => void
  enter: () => void
}) {
  const { book } = useGuild()
  const max = next(book)
  const locked = id > max
  const mission = missions[id]
  const region = regionOf(id)
  const best = book.best[id]
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { body.current!.scrollTop = 0 }, [id, blocked])
  return (
    <aside className="g-paper g-level-card" aria-label="Trial details">
      <div className="g-scroll-body" ref={body} tabIndex={0} role="region" aria-label="Quest scroll">
        <div className="g-flourish"><span />{isBoss(id) ? 'Boss Trial' : 'Star Trial'} · {num(id)}<span /></div>
        <h2>{mission.title}</h2>
        <Portrait region={region} />
        <strong>Guardian · {regions[region].guard}</strong>
        {!locked && <p className="g-tale">{mission.story}</p>}
        {blocked != null && blocked > max && (
          <p className="g-reason" role="status">Trial {num(blocked)} is locked. {prerequisite(blocked)}.</p>
        )}
        {locked && <p className="g-reason"><LockKeyhole size={16} />{prerequisite(id)}</p>}
        <p className="g-goal">{mission.goal}</p>
        <div className="g-tags" aria-label="SQL concepts">
          {mission.cards.map(k => <code key={k}>{k}</code>)}
        </div>
        <div className="g-best">
          <span>Best</span><Stars n={best} /><span>{best ? best + (best === 1 ? ' star' : ' stars') : 'Not cleared'}</span>
        </div>
      </div>
      <div className="g-map-actions">
        <button className="g-dark" onClick={locked ? () => choose(id - 1) : enter}>
          {locked ? <LockKeyhole size={18} /> : <Swords size={19} />}
          {locked ? 'View prior trial' : 'Enter trial'}
        </button>
        {id !== max && <button className="g-link" onClick={() => choose(max)}>Current trial</button>}
      </div>
    </aside>
  )
}

export type MapPosition = { id: number; top: number; list: boolean; height: number }
type AtlasProps = {
  selected: number
  position: RefObject<MapPosition | null>
  simple: boolean
  list: boolean
  setList: (value: boolean) => void
}

export function Atlas({ selected: id, position, simple, list, setList }: AtlasProps) {
  const { book, update, cue, quiet, lite } = useGuild()
  const navigate = useNavigate()
  const { state } = useLocation()
  const mobile = useSyncExternalStore(observeViewport, () => compactQuery.matches)
  const [failed, setFailed] = useState(false)
  const textOnly = simple || failed || list
  const region = regionOf(id)
  const area = regions[region]
  const max = next(book)
  const local = book.best.slice(area.at, regions[region + 1]?.at)
  const confirmed = useRef(region)
  const nodes = useRef<HTMLDivElement>(null)
  // Consume the first-clear message once. Refresh, replay and the final boss cannot add paths.
  const [highlight, setHighlight] = useState<number | undefined>()
  const [won, setWon] = useState<number | undefined>(() => {
    if (quiet || lite || textOnly || id !== max || book.best[id]) return
    if (state?.won === id - 1 && book.best[id - 1]) return id - 1
  })
  useEffect(() => {
    if (state?.won != null) navigate(mapAt(id), { replace: true })
  }, [state, id, navigate])
  // Changes to a mixer setting must not restart the map's entrance.
  const enterRegion = useEffectEvent(() => cue('enter', confirmed.current))
  useEffect(() => {
    if (position.current === null) enterRegion()
    return () => silence('ambient')
  }, [position])
  useEffect(() => {
    const stop = () => {
      if (!document.hidden) return
      setWon(undefined)
      setHighlight(undefined)
    }
    document.addEventListener('visibilitychange', stop)
    return () => document.removeEventListener('visibilitychange', stop)
  }, [])

  function center(el: HTMLElement, index: number) {
    const node = nodeAt(el, index)
    const middle = el.clientHeight / 2
    const inset = index === 0 && el.clientHeight >= 220 ? 24 : 0
    el.scrollTop += node.getBoundingClientRect().top - el.getBoundingClientRect().top +
      node.offsetHeight / 2 - middle + inset
  }

  useLayoutEffect(() => {
    const el = nodes.current!
    const previous = position.current
    if (previous?.id === id && previous.list === textOnly && previous.height === el.clientHeight) {
      el.scrollTop = previous.top
    } else {
      center(el, id)
    }
    let height = el.clientHeight
    const observer = new ResizeObserver(() => {
      if (height !== el.clientHeight) center(el, id)
      height = el.clientHeight
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      position.current = { id, top: el.scrollTop, list: textOnly, height }
    }
  }, [position, id, textOnly, mobile])

  function choose(index: number, confirm = true) {
    if (confirm) {
      const targetRegion = regionOf(index)
      if (targetRegion !== confirmed.current) {
        cue('region', targetRegion)
        setHighlight(targetRegion)
      } else {
        cue('note')
      }
      confirmed.current = targetRegion
    }
    if (index !== id || state?.locked != null) {
      setWon(undefined)
      navigate(mapAt(index), { replace: true })
    } else if (confirm) {
      center(nodes.current!, index)
    }
  }

  function enter(index: number) {
    if (index > max) {
      cue('error')
      return
    }
    update(b => ({ ...b, started: true, current: index }))
    cue('page')
    navigate(gate(index), { state: { fromMap: mapAt(index) } })
  }

  function keyDown(e: React.KeyboardEvent, i: number) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) enter(i)
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      const target = i + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1)
      if (missions[target]) nodeAt(nodes.current!, target).focus({ preventScroll: true })
    }
  }

  const coords = mobile ? mobilePoints : points
  const current = missions[id]
  return (
    <div className={'g-atlas' + (textOnly ? ' g-as-list' : '')}>
      <div className="g-map-panel">
        <div className="g-atlas-header">
          <Compass size={72} />
          <div className="g-chapter-name">
            <small>Star Map · {['Chapter I', 'Chapter II', 'Chapter III', 'Final Chapter'][region]}</small>
            <h1>{area.name}</h1>
          </div>
          <div className="g-area-progress">
            <span>{local.filter(Boolean).length}/{local.length} cleared</span>
            <span><Star size={16} fill="currentColor" />{sum(local)}/{local.length * 3} stars</span>
          </div>
          {simple || failed ? <span className="g-fallback" role="status">{failed ? 'Art unavailable · ' : ''}Trial list</span> :
            <button className="g-view-switch" onClick={() => { setWon(undefined); setList(!list) }}>
              {list ? <MapIcon size={18} /> : <List size={18} />}{list ? 'Map' : 'List'}
            </button>}
        </div>
        <nav className="g-regions" aria-label="Regions">
          {regions.map((r, i) => (
            <button key={r.name} aria-current={i === region ? 'location' : undefined}
              onClick={() => choose(r.at)}>
              {r.name}
            </button>
          ))}
        </nav>
        <div className="g-scrollmap" ref={nodes} role="group" aria-label="Choose a trial">
          <div className="g-terrain">
            {!textOnly && (
              <>
                <div className="g-chapters" aria-hidden="true">
                  {(mobile ? regions.map((_, i) => 'compact/region-' + i) : ['atlas']).map(src =>
                    <img key={src} src={import.meta.env.BASE_URL + 'guild/' + src + '.webp'} alt="" onError={() => setFailed(true)} />)}
                  {highlight === region && region !== 3 && !isBoss(id) && !quiet && !lite && (
                    <span key={region} className={'g-landmark g-landmark-' + region}
                      onAnimationEnd={() => setHighlight(undefined)} />
                  )}
                </div>
                <Track mobile={mobile} unlocked={max} won={won} />
              </>
            )}
            {missions.map((mission, i) => {
              const [x, y] = coords[i]
              const best = book.best[i]
              const locked = i > max
              const status = locked ? prerequisite(i) : best ? 'Cleared · ' + best + (best === 1 ? ' star' : ' stars') : 'Open'
              const chapter = regions[regionOf(i)]
              const boss = isBoss(i)
              return (
                <button key={i} data-node={i}
                  style={{ '--x': x + '%', '--y': y + '%' } as React.CSSProperties}
                  aria-label={chapter.name + ' · Trial ' + num(i) + ' ' + mission.title + (boss ? ' · Boss' : '') + ' · ' + status}
                  aria-pressed={id === i}
                  className={['g-node', locked ? 'sealed' : best ? 'done' : 'ready', boss ? 'chief' : '',
                    i === id ? 'chosen' : ''].join(' ')}
                  onFocus={event => { if (event.currentTarget.matches(':focus-visible')) choose(i, false) }}
                  onKeyDown={e => keyDown(e, i)}
                  onClick={() => choose(i)}
                >
                  <span className="g-wax">
                    {num(i)}
                    {locked ? <LockKeyhole size={16} /> : best ? <Check size={18} /> : null}
                    {boss && <Crown size={21} className="g-crown" />}
                    {!!best && !locked && <Stars n={best} />}
                  </span>
                  <span className="g-node-name">
                    {textOnly && <small>{chapter.name}{boss && ' · Boss'}</small>}
                    {mission.title}
                    {textOnly && <span>{status}</span>}
                  </span>
                </button>
              )
            })}
            {won != null && !textOnly && (
              <span className="g-traveller" aria-hidden="true" onAnimationEnd={() => setWon(undefined)}
                style={{ '--x': coords[won][0] + '%', '--y': coords[won][1] + '%',
                  '--tx': coords[id][0] + '%', '--ty': coords[id][1] + '%' } as React.CSSProperties}>
                <Star fill="currentColor" />
              </span>
            )}
          </div>
        </div>
        <div className="g-map-key">
          <span>Selected · {num(id)} {current.title}</span>
          <span>{id > max ? 'Locked' : book.best[id] ? 'Cleared · Replay' : 'Open'}</span>
        </div>
        <div className="g-sr" role="status" aria-atomic="true">
          {area.name} · Trial {num(id)} {current.title} · {area.guard}. {id > max ? prerequisite(id) : current.goal}
        </div>
      </div>
      <MissionScroll id={id} blocked={state?.locked} choose={choose} enter={() => enter(id)} />
    </div>
  )
}
