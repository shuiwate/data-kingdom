import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Award, BookOpen, ChevronRight, RotateCw, Star } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Compass, Glyph, RiskBadge, Rune } from './Art'
import { mastery, next, rank, sum, useGuild } from './state'
import { gate, catalogMain as mainSpells, mapAt, missions, notes, num, regions, catalog as spells, type Issue } from './world'

const issues = Object.keys(notes) as Issue[]
const linkTo = (word: string) => '/guild/book/' + encodeURIComponent(word)

export function Library({ initial }: { initial?: string }) {
  const { book, cue, quiet } = useGuild()
  const back = useLocation().state?.back
  const [index, set] = useState(
    Math.max(
      0,
      spells.findIndex((s) => s[0] === (initial || book.last)),
    ),
  )
  const [tab, switchTab] = useState(
    issues.includes(initial as Issue) ? 2 : index >= 6 ? 1 : 0,
  )
  const [reverse, flip] = useState(false)
  const [turning,turn]=useState(false)
  const timers=useRef<number[]>([])
  function cancelTurn(){timers.current.forEach(clearTimeout);timers.current=[]}
  useEffect(()=>()=>cancelTurn(),[])
  function turnCard(){
    if(turning)return
    cue('page')
    if(quiet){flip(!reverse);return}
    turn(true)
    timers.current=[window.setTimeout(()=>flip(!reverse),160),window.setTimeout(()=>turn(false),320)]
  }
  const [key, name, motto, effect, example, tip, id] = spells[index]
  const stats = book.stats[key]
  const jump = (n: number) => {
    cancelTurn()
    turn(false)
    cue('page')
    set(n)
    flip(false)
    switchTab(n >= 6 ? 1 : 0)
  }
  useEffect(() => {
    const arrow = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || tab === 2 || document.querySelector('dialog[open]')) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const n = (index + (e.key === 'ArrowLeft' ? -1 : 1) + spells.length) % spells.length
        e.preventDefault()
        cancelTurn()
        turn(false)
        set(n)
        switchTab(n >= 6 ? 1 : 0)
        flip(false)
      }
    }
    window.addEventListener('keydown', arrow)
    return () => window.removeEventListener('keydown', arrow)
  }, [index, tab])
  return (
    <div className="g-reading">
      <Link className="g-back" to={back || mapAt(next(book))}>
        <ArrowLeft size={17} />
        Back to {back ? 'trial' : 'map'}
      </Link>
      <div className="g-bookspread">
        <section className="g-paper">
          <h1>
            <BookOpen size={28} />
            Grimoire
          </h1>
          <div className="g-tabs">
            {['Core spells', 'Runes', 'Backlash'].map((t, i) => (
              <button
                aria-pressed={tab === i} className={tab === i ? 'active' : ''}
                key={t}
                onClick={() => (i === 2 ? switchTab(2) : jump(i === 0 ? 0 : 6))}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === 2 ? (
            <div className="g-errors">
              {issues.map((code) =>
                book.errors[code] ? (
                  <details key={code} open={code === initial}>
                    <summary>
                      {notes[code][0]} × {book.errors[code]}
                    </summary>
                    <p>{notes[code][1]}</p>
                    <pre>{notes[code][2]}</pre>
                  </details>
                ) : (
                  <div key={code}>◇ Encounter this backlash to unlock it</div>
                ),
              )}
            </div>
          ) : (
            <div className={'g-toc ' + (tab === 1 ? 'compact' : '')}>
              {spells.map(
                ([word, label], i) =>
                  (tab === 0) === i < 6 && (
                    <button key={word} aria-pressed={i === index} className={i === index ? 'active' : ''} onClick={() => jump(i)}>
                      <Rune word={word} size={24} />
                      <b>{label}</b>
                      <code>{word}</code>
                      {!tab && <small>{mastery(book, word)}</small>}
                    </button>
                  ),
              )}
            </div>
          )}
        </section>
        <section className="g-paper g-detail">
          {tab === 2 ? (
            <>
              <Compass size={90} />
              <h2>Backlash</h2>
              <p>
                {Object.keys(book.errors).length} / {issues.length} discovered
              </p>
              <p>Open a backlash to see the SQL cause and a suggested fix. Automatic checks cost no stars.</p>
              <Link className="g-dark" to={back || gate(next(book))}>
                Back to trial
              </Link>
            </>
          ) : (
            <>
              <div className="g-flourish">
                <span />Page {num(index)} <RiskBadge word={key} />
                <span />
              </div>
              <button
                className={'g-collector ' + (reverse ? 'flipped' : '') + (turning?' turning':'')}
                onClick={turnCard}
                aria-pressed={reverse}
              >
                {!reverse ? (
                  <>
                    <Rune word={key} size={32} />
                    <strong>{name}</strong>
                    <code>{key}</code>
                    <b>“{motto}”</b>
                    <span>{effect}</span>
                    <small>Arguments · {example}</small>
                  </>
                ) : (
                  <>
                    <b>Spell and SQL</b>
                    <code>
                      【{name}】{example}
                    </code>
                    <code>
                      {key} {example}
                    </code>
                    <span>Effect · {effect}</span>
                    <span>Tip · {tip}</span>
                  </>
                )}
                <small>
                  <RotateCw size={14} /> Flip · {reverse ? 'Front' : 'Syntax'}
                </small>
              </button>
              <div className="g-browse">
                <button onClick={()=>jump((index+spells.length-1)%spells.length)}>Previous</button>
                <span>{index+1} / {spells.length}</span>
                <button onClick={()=>jump((index+1)%spells.length)}>Next</button>
              </div>
              <p>
                <Glyph name="mastery" size={16}/> {mastery(book, key)} · Casts {stats?.casts || 0} · Wins {stats?.passes || 0} · Issues {sum(Object.values(stats?.errors??{}))}
              </p>
              {stats &&
                Object.entries(stats.errors).map(([code, n]) => (
                  <Link key={code} to={linkTo(code)}>
                    {notes[code as Issue][0]} × {n}
                  </Link>
                ))}
              <Link className="g-dark" to={id <= next(book) ? gate(id) : mapAt(id)}>
                Trial · {missions[id].title}
                <ChevronRight size={16} />
              </Link>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

export function Journal() {
  const { book, reset } = useGuild()
  const stars = sum(book.best)
  const { xp, level, title } = rank(stars)
  const id = next(book)
  const passed = book.best.filter(Boolean).length
  const collected = [passed > 0, book.best.includes(3), book.solo, !!book.best.at(-1)]
  const errors = Object.entries(book.errors).sort((a, b) => b[1] - a[1])
  return (
    <div className="g-reading">
      <Link className="g-back" to={mapAt(id)}>
        <ArrowLeft size={17} />
        Back to map
      </Link>
      <div className="g-bookspread">
        <section className="g-paper g-profile">
          <h1>Journal</h1>
          <Compass size={98} />
          <h2>{title}</h2>
          <div>
            Lv. {level} · {xp} XP
          </div>
          <progress aria-label="Level progress" value={xp % 100} max="100" />
          <p>
            ★ {stars} / 36 · {passed} / 12 trials cleared
          </p>
          <Link className="g-dark" to={gate(id)}>
            {!passed ? 'Begin' : passed === 12 ? 'Replay finale' : 'Continue'} · {missions[id].title}
            <ChevronRight size={16} />
          </Link>
          <h3>Guild Badges</h3>
          <div className="g-medals">
            {['First Win', 'Three Stars', 'Solo Cast', 'Safe Passage'].map((s, i) => (
              <div className={collected[i] ? 'lit' : ''} key={s}>
                <Award size={31} />
                {s}
                <small>{collected[i] ? 'Earned' : 'Locked'}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="g-paper g-record">
          <h2>Star Map Progress</h2>
          {regions.map(({ name, at }, i) => {
            const values = book.best.slice(at, regions[i + 1]?.at)
            return (
              <Link key={at} to={mapAt(at)}>
                {name}
                <progress aria-label={name + ' progress'} value={values.filter(Boolean).length} max={values.length} />
                {values.filter(Boolean).length}/{values.length} <Star size={14} />
                {sum(values)}
                <ChevronRight size={14} />
              </Link>
            )
          })}
          <h3>Spell Mastery</h3>
          <div className="g-skills">
            {mainSpells.map(([key, name]) => (
              <Link key={key} to={linkTo(key)}>
                <Rune word={key} size={24}/>{name}
                <small>{mastery(book, key)}</small>
                <small>Casts {book.stats[key]?.casts??0} · Wins {book.stats[key]?.passes??0} · Issues {sum(Object.values(book.stats[key]?.errors??{}))}</small>
              </Link>
            ))}
          </div>
          <h3>Common Backlashes</h3>
          {errors.length ? (
            errors.map(([code, n]) => (
              <div className="g-study-row" key={code}>
                <Link to={linkTo(code)}>{notes[code as Issue][0]} × {n} ›</Link>
                <Link to={gate(Math.min(id,code==='RANGE'?9:code==='SEAL'?11:code==='AMBIGUOUS'?4:0))}>Practice</Link>
              </div>
            ))
          ) : (
            <p>No backlash encountered yet.</p>
          )}
        </section>
      </div>
      <p className="g-local">
        Progress is saved in this browser only. <button onClick={reset}>Reset progress</button>
      </p>
    </div>
  )
}
