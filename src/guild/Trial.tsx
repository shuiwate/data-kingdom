import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Feather,
  Layers3,
  Link2,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
} from 'lucide-react'
import { compile } from './compiler'
import { spellInk } from './spellStyle'
import { Dialog, Glyph, Portrait, Rune, Stars } from './Art'
import { Diagnostics, Editor, Results } from './Workbench'
import { Mirror, Circle } from './Notation'
import { trace, selectionAt, slots } from './trace'
import { diagnosis, explain } from './diagnosis'
import './trial.css'
import './notation.css'
import { sequence, type Phase } from './performance'
import { rank, startDraft, sum, useGuild, type Draft, type RecordBook } from './state'
import {
  arcs,
  gate,
  isBoss,
  mapAt,
  missions,
  notes,
  num,
  regionOf,
  regions,
  schema,
  spell,
  type Issue,
  type Word,
} from './world'
import type { Verdict } from './judge'
import { useEngine } from './useEngine'

const hints = ['Spark', 'Path', 'Answer']
const tabs = ['Mirror', 'Results', 'Insights', 'Cards']
const narrow = '(max-width:760px)'

// Preserve the editor and selection as the soft keyboard changes the visual viewport.
function useVisibleEditor() {
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const editor = area.current!
    const root = editor.closest<HTMLElement>('.g-trial-wrap')!
    const viewport = window.visualViewport
    let frame = 0
    function fit() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const height = viewport?.height ?? window.innerHeight
        const top = viewport?.offsetTop ?? 0
        const gap = Math.max(0, window.innerHeight - top - height)
        root.style.setProperty('--keyboard-gap', gap + 'px')
        root.dataset.size = height < 220 ? 'tiny' : height < 320 ? 'small' : height < 480 ? 'compact' : 'full'
        if (!matchMedia(narrow).matches || document.activeElement !== editor) return
        const rect = editor.getBoundingClientRect()
        const bottom = top + height - (height < 220 ? 6 : 80)
        if (rect.top < top + 6) window.scrollBy(0, rect.top - top - 6)
        else if (rect.bottom > bottom) window.scrollBy(0, rect.bottom - bottom)
      })
    }
    fit()
    editor.addEventListener('focus', fit)
    viewport?.addEventListener('resize', fit)
    viewport?.addEventListener('scroll', fit)
    window.addEventListener('resize', fit)
    return () => {
      cancelAnimationFrame(frame)
      editor.removeEventListener('focus', fit)
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      window.removeEventListener('resize', fit)
    }
  }, [])
  return area
}
const rewardStars = (draft: Draft) => (draft.hints.some((h) => h > 0) ? 1 : draft.hints.length ? 2 : 3)

function Scroll({
  id,
  draft,
  hint,
  openHint,
}: {
  id: number
  draft: Draft
  hint: number
  openHint: (n: number) => void
}) {
  const m = missions[id]
  const [hintsOpen, toggleHints] = useState(false)
  const tables =
    id === 11
      ? (['old_log'] as const)
      : id === 4
        ? (['villagers', 'crystals'] as const)
        : id < 4
          ? (['villagers'] as const)
          : (['crystals'] as const)
  return (
    <aside className="g-paper g-quest">
      <h2>
        <ScrollText size={22} />
        Quest Scroll
      </h2>
      <blockquote>{m.story}</blockquote>
      <h3>Objective</h3>
      <p>{m.goal}</p>
      <div className="g-tags">
        {m.cards.map((k) => (
          <code key={k}>{k}</code>
        ))}
      </div>
      {id !== 7 && (
        <details open={id === 0 && !matchMedia('(max-width:760px)').matches}>
          <summary>Table schema</summary>
          {tables.map((name) => (
            <div className="g-schema" key={name}>
              <b>{name}</b>
              {schema[name].map(([field, type, note]) => (
                <div key={field}>
                  <code>{field}</code>
                  <small>{type}</small>
                  <span>{note}</span>
                </div>
              ))}
            </div>
          ))}
        </details>
      )}
      <div className="g-hint-row" data-expanded={hintsOpen}>
        {id === 0 && (
          <button className="g-hint-toggle" aria-expanded={hintsOpen} onClick={() => toggleHints(!hintsOpen)}>
            <CircleHelp size={16} /> Hints <span aria-hidden="true">{hintsOpen ? '−' : '+'}</span>
          </button>
        )}
        <h3>
          <CircleHelp size={16} />
          Hints
        </h3>
        <span>Max {rewardStars(draft)} ★</span>
      </div>
      <div className="g-hints">
        {hints.map((name, i) => (
          <button key={name} className={hint === i ? 'active' : ''} onClick={() => openHint(i)}>
            <Glyph name={['hint-spark','hint-path','hint-script'][i]} size={16}/>{name}
            <small>{draft.hints.includes(i) ? 'Used' : 'Max ' + (i === 0 ? 2 : 1) + ' ★'}</small>
          </button>
        ))}
      </div>
      {hint >= 0 && (
        <div className="g-hint-text">
          {hint === 0 ? (
            m.tip
          ) : (
            <pre>
              {hint === 1
                ? m.answer
                    .split('\n')
                    .map((l) => (l.match(/^(?:GROUP BY|ORDER BY|\w+)/)?.[0] || '') + ' …')
                    .join('\n')
                : m.answer + ';'}
            </pre>
          )}
        </div>
      )}
      <p className="g-fine">
        Only a cast that runs and misses the target counts as a failed attempt. Tests, syntax errors and blocked spells don’t count. Failed attempts · {draft.fails}
      </p>
    </aside>
  )
}

function logAction(book: RecordBook, keys: Word[], code: Issue | undefined, pass: boolean | undefined) {
  const stats = { ...book.stats },
    errors = { ...book.errors }
  if (code) errors[code] = (errors[code] || 0) + 1
  new Set(keys).forEach((k) => {
    const item = { ...(stats[k] || { casts: 0, passes: 0, errors: {} }) }
    if (pass !== undefined) item.casts++
    if (pass) item.passes++
    if (code) item.errors = { ...item.errors, [code]: (item.errors[code] || 0) + 1 }
    stats[k] = item
  })
  return { stats, errors }
}

type Reward = { stars: number; gained: number; previous: number; first: boolean }
export default function Trial({ id }: { id: number }) {
  const { book, update, cue, unsaved, retrySave, quiet, lite, particles, protect } = useGuild()
  const navigate = useNavigate()
  const mission = missions[id],
    region = regionOf(id)
  const area = useVisibleEditor()
  const echo = useRef<HTMLElement>(null)
  const [active, light] = useState(0)
  const [hint, setHint] = useState(-1)
  const [tab, setTab] = useState(() => id !== 0 && matchMedia(narrow).matches ? 3 : 0)
  useEffect(() => {
    const media = matchMedia(narrow)
    const sync = () => { if (!media.matches) setTab(t => t === 3 ? 0 : t) }
    media.addEventListener('change',sync)
    return () => media.removeEventListener('change',sync)
  }, [])
  const [confirm, ask] = useState(false)
  const [value, set] = useState<Verdict>()
  const [phase,stage]=useState<Phase>('idle')
  const [trimmed,trim]=useState(false)
  const [accepted,accept]=useState(false)
  const scene=useRef<ReturnType<typeof sequence>|null>(null)
  const previousSlow=useRef(false)
  const [busy, start] = useState('')
  const [reward, win] = useState<Reward>()
  const [report, show] = useState(false)
  const [sealOpen, openSeal] = useState(false)
  const [backup, saveBackup] = useState<{ total: number; revision: number; url: string }>()
  useEffect(() => () => { if (backup) URL.revokeObjectURL(backup.url) },[backup])
  const [count, verify] = useState('')
  const [trueName, sign] = useState('')
  const [preview, look] = useState<Word>()
  const [revision, revise] = useState(0)
  const [composing, compose] = useState(false)
  const [notice, notify] = useState('')
  const viewed = useRef(-1)
  const lock = useRef(false)
  const lastClick = useRef({ revision: -1, mode: '', time: 0 })
  const review = useRef<HTMLButtonElement>(null)
  const draft = book.drafts[id] || startDraft(id)
  const { input } = draft
  const compiled = compile(input, id, false)
  const { probe, run, reload, invalidate } = useEngine(id, input, revision, composing)
  const issue = value?.pass || composing || !input.trim() ? undefined : value?.issue || probe?.issue || compiled.problem
  const sealTarget = id === 11 && issue?.code === 'SEAL' && !!probe && !compile(input, id, true).problem
  const countOK = backup?.revision === revision && String(backup.total) === count
  const confirmed = sealTarget && sealOpen && countOK && trueName === 'old_log'
  const guarded = issue?.code === 'RANGE' || issue?.code === 'SEAL'
  const valid = !!probe && !issue && !composing
  const [loading,delay]=useState(0)
  useEffect(()=>{
    if(probe || composing || !input.trim())return
    const short=window.setTimeout(()=>delay(1),150)
    const long=window.setTimeout(()=>delay(2),1000)
    return ()=>{clearTimeout(short);clearTimeout(long)}
  },[probe,composing,input,revision])
  const pending = !probe && !composing && input.trim() ? loading:0
  // The glyph describes the visible message. A valid query can still miss the goal.
  const statusSymbol = (() => {
    if (busy || composing || !input.trim() || pending) return 'risk-normal'
    if (value?.pass) return 'check'
    if (value?.pass === false) return 'error'
    if (issue?.code === 'SEAL') return 'lock'
    if (issue?.code === 'RANGE') return 'chain'
    if (issue) return 'error'
    if (compiled.warning) return 'warning'
    return valid ? 'check' : 'risk-normal'
  })()
  useLayoutEffect(()=>{
    area.current?.closest('main')?.querySelector('h1')?.focus({preventScroll:true})
    const hide=()=>{if(document.hidden) scene.current?.skip()}
    document.addEventListener('visibilitychange',hide)
    return ()=>{scene.current?.stop();document.removeEventListener('visibilitychange',hide)}
  },[area])
  useLayoutEffect(()=>{
    if(scene.current){
      scene.current.settings.cue=cue
      if(quiet)scene.current.skip()
    }
  },[cue,quiet])
  const lastProbe=useRef(-1)
  const lastSignal=useRef('')
  useEffect(()=>{
    if(!probe || composing || lastProbe.current===revision)return
    lastProbe.current=revision
    const signal=valid?'ready':issue?.code==='TABLE' &&
      /^SELECT\s+(?:id|name|role|rank)(?:\s*,\s*(?:id|name|role|rank))*$/i.test(compiled.sql)?'clause':''
    if(signal && lastSignal.current!==signal && revision>0)cue(signal)
    lastSignal.current=signal
  },[probe,composing,valid,revision,cue,issue?.code,compiled.sql])
  const [position,cursor]=useState(0)
  const [hot,mark]=useState(-1)
  const [repair,propose]=useState(false)
  const [before,remember]=useState<string>()
  const parts=trace(input,compiled,revision)
  const caret=selectionAt(parts,position)
  const selected=hot>=0?hot:caret
  const list=slots(input,parts,compiled,valid,issue,[!!backup||!!value?.pass,countOK||!!value?.pass,confirmed||!!value?.pass])
  const link={parts,list,selected,caret,mark,jump}
  const code=diagnosis(id,compiled,issue,value??probe)
  const detail = code && explain(id, code, issue, value ?? probe, compiled)
  const ghost= !parts.some(p=>p.depth>0) && parts.length &&
    (code==='MISSING_REQUIRED_CLAUSE'?'FROM':
      (code==='DELETE_WITHOUT_WHERE'||code==='UPDATE_WITHOUT_WHERE')?'WHERE':undefined) || undefined
  const end = input.match(/;\s*$/)?.index ?? input.length
  const at = ghost === 'FROM'
    ? parts.find(p => ['WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT'].includes(p.key))?.source[0] ?? end
    : end
  const spacer=at && !/\s/.test(input[at-1])?'\n':''
  const template=ghost?spacer+'【'+spell(ghost)[1]+'】 ':''
  const fixed=input.slice(0,at)+template+(at<end?'\n':'')+input.slice(at)
  const previewSlot=()=>{if(ghost&&!busy)propose(true)}
  function jump(index:number,range?:[number,number]){
    const part=parts[index]
    if(!part||part.version!==revision)return
    const [a,b]=range??part.source
    mark(-1)
    cursor(a)
    focus(input.slice(0,a).split('\n').length-1,a)
    area.current?.setSelectionRange(a,b)
  }
  const boundary = id === 1 && value?.pass === false && value.wanted?.values.length === 3 &&
    value.result?.values.length === 2 && value.result.columns.join(',').toLowerCase() === 'name,rank' &&
    /^select name,\s*rank\s+from villagers\s+where rank\s*>\s*3$/i.test(compiled.sql) &&
    value.wanted.values.some(([name, level]) => name === 'Noah' && level === 3)
  const guidance = boundary ? 'Missing row · Noah (rank 3). “At least 3” includes 3. Change > to >=.' : ''
  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => notify('Still running. You can stop the query at any time.'), 1000)
    return () => clearTimeout(timer)
  }, [busy])
  function save(d: Draft) {
    update((b) => ({ ...b, current: id, started: true, drafts: { ...b.drafts, [id]: d } }))
  }
  function change(text: string) {
    if (busy || lock.current) return
    scene.current?.stop()
    scene.current=null
    stage('idle')
    delay(0)
    clearSeal()
    mark(-1)
    remember(undefined)
    revise(n => n + 1)
    notify('')
    win(undefined)
    save({ ...draft, input: text })
    set(undefined)
    if (tab === 1) setTab(0)
  }
  function focus(i: number, position?: number) {
    light(i)
    const el = area.current
    if (!el) return
    const pos =
      position ??
      input
        .split('\n')
        .slice(0, i + 1)
        .join('\n').length
    el.focus()
    el.setSelectionRange(pos, pos)
    el.scrollTo({ top: Math.max(0, (i - 2) * 36) })
  }
  function insert(k: Word, line?: number) {
    if (!mission.cards.includes(k) || busy) return
    const rows = input.split('\n')
    const token = '【' + spell(k)[1] + '】'
    const present=parts.findIndex(p=>!p.depth&&p.key===k)
    if(line===undefined && present>=0){jump(present);return}
    const existing = compiled.words.indexOf(k)
    let i = line ?? (existing >= 0 ? existing : Math.min(active, rows.length - 1))
    if (line === undefined && existing >= 0) {
      focus(existing)
      return
    }
    if (k === 'DISTINCT') {
      i = Math.max(0, compiled.words.indexOf('SELECT'))
      rows[i] = rows[i].replace(/(【Reveal】|【探测咒】|SELECT)\s*/i, '$1 ' + token + ' ')
    } else if (k === 'AS' || k === 'ON') {
      i = Math.max(0, compiled.words.indexOf(k === 'AS' ? 'SELECT' : 'JOIN'))
      rows[i] = rows[i].trimEnd() + ' ' + token + ' '
    } else if (line !== undefined || existing < 0) {
      const suffix =
        (
          { INSERT: 'INTO ', DELETE: 'FROM ', CREATE: 'TABLE ', DROP: 'TABLE ' } as Partial<
            Record<Word, string>
          >
        )[k] || ''
      if (line === undefined && rows[i]?.trim()) {
        const order = compiled.primary === 'SELECT' ? ['WITH', ...arcs] : mission.cards
        const after = compiled.words.findIndex((w) => w && order.indexOf(w) > order.indexOf(k))
        i = after < 0 ? rows.length : after
      }
      if (rows[i]?.trim()) rows.splice(i, 0, '')
      rows[i] = token + suffix
    }
    change(rows.join('\n'))
    requestAnimationFrame(() => focus(i, rows.slice(0, i + 1).join('\n').length))
    cue('note')
  }
  function restart() {
    remember(undefined)
    cursor(0)
    mark(-1)
    revise(n => n + 1)
    notify('')
    save(startDraft(id))
    light(0)
    set(undefined)
    win(undefined)
    show(false)
    ask(false)
    setTab(0)
    setHint(-1)
    clearSeal()
    requestAnimationFrame(() => area.current?.focus())
  }
  function hintAt(n: number) {
    if (busy || lock.current || sealOpen || value?.pass) return
    setHint(hint === n ? -1 : n)
    if (!draft.hints.includes(n)) save({ ...draft, hints: [...draft.hints, n] })
  }
  function clearSeal() {
    openSeal(false)
    saveBackup(undefined)
    verify('')
    sign('')
  }
  function cancelSeal() {
    if (busy === 'backup') stop()
    clearSeal()
    notify('Canceled. The table is intact.')
  }
  function backupNow() {
    if (!sealOpen || !sealTarget || lock.current || backup) return
    lock.current = true
    start('backup')
    run('backup', (v) => {
      lock.current = false
      start('')
      notify('')
      if (!v.snapshot || v.total === undefined) {
        clearSeal()
        set(v)
        setTab(2)
        return
      }
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(v.snapshot)], { type: 'application/vnd.sqlite3' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = 'old_log-backup.sqlite'
      link.click()
      saveBackup({total:v.total, revision, url})
    })
  }
  function revealFeedback() {
    const panel = echo.current
    if (!panel) return
    panel.focus({ preventScroll: true })
    panel.scrollIntoView({ block: 'start' })
  }
  // Wait for the submitted result to replace the shorter Mirror panel before
  // scrolling above the fixed action bar. Automatic probes never set value.
  useLayoutEffect(() => {
    if (!value || value.pass || !matchMedia(narrow).matches) return
    if (id === 0 || value.issue?.code === 'TIMEOUT') revealFeedback()
  }, [id, value])
  function finish(v: Verdict) {
    if (!v.pass) {
      lock.current = false
      start('')
      set(v)
      setTab(v.issue ? 2 : 1)
      if(v.pass===false||v.issue) scene.current?.reject(v.issue?.code==='TIMEOUT')
      else cue('trial')
    }
    notify(v.issue ? v.issue.message + ' No failure recorded.' : v.pass === false
      ? 'Cast failed. One failed attempt recorded. Review the differences.'
      : v.pass ? '' : 'Test run · Unscored. Rows ' + v.result?.values.length + ' · Columns ' + v.result?.columns.length)
    const code = v.issue?.code ?? (v.pass === false ? 'DIFF' : undefined)
    if (v.pass === undefined && !code) return
    const stars = rewardStars(draft)
    const gained = Math.max(0, stars - book.best[id])
    update((b) => {
      const best = b.best.slice()
      if (v.pass) best[id] = Math.max(best[id], stars)
      const turn = { ...draft, fails: draft.fails + Number(v.pass === false) }
      return {
        ...b,
        started: true,
        best,
        last: compiled.primary,
        current: v.pass ? Math.min(id + 1, 11) : id,
        ...logAction(b, compiled.keys, code, v.pass),
        solo: b.solo || !!(v.pass && !draft.hints.length),
        drafts: { ...b.drafts, [id]: turn },
      }
    })
    if (v.pass) {
      const previous=sum(book.best)
      accept(true)
      win({ stars, gained, previous, first: !book.best[id] })
      scene.current?.accept(stars,rank(previous+gained).level>rank(previous).level,()=>{
        lock.current=false
        accept(false)
        start('')
        set(v)
        setTab(1)
        notify('')
        show(true)
      })
    }
  }
  function execute(mode: 'cast' | 'try' | 'confirm-drop', now: number) {
    if (lock.current || busy || composing || report || value?.pass || confirm) return
    if (mode === 'confirm-drop' ? !confirmed : (!valid || sealOpen || compiled.primary === 'DROP')) return
    if (lastClick.current.revision === revision && lastClick.current.mode === mode && now - lastClick.current.time < 300) return
    lastClick.current = { revision, mode, time: now }
    lock.current = true
    clearSeal()
    start(mode === 'confirm-drop' ? 'cast' : mode)
    notify('')
    scene.current?.stop()
    trim(false)
    stage('idle')
    set(undefined)
    scene.current=mode==='try'?null:sequence({
      primary:compiled.primary, groups:compiled.keys.length, quiet,lite,cue, phase:stage,
      downgrade:protect, trim:()=>trim(true), last:previousSlow,
    })
    run(mode,finish)
  }
  function stop() {
    if(accepted)return
    scene.current?.stop()
    scene.current=null
    stage('idle')
    invalidate(true)
    clearSeal()
    lock.current = false
    start('')
    set(undefined)
    notify('Stopped. No grade or failure recorded.')
    revise(n => n + 1)
  }
  function closeReport() {
    show(false)
    setTab(1)
    requestAnimationFrame(() => review.current?.focus())
  }
  function viewIssue() {
    setTab(2)
    if(guarded)cue('lock')
    // Discover a blocked entry only on explicit inspection, never while typing.
    if (issue && !value?.issue && viewed.current !== revision) {
      viewed.current = revision
      update(b => ({...b, ...logAction(b, compiled.keys, issue.code, undefined)}))
    }
  }
  function keepEditor(e: React.MouseEvent) {
    if (document.activeElement === area.current && matchMedia(narrow).matches) e.preventDefault()
  }
  function locate() {
    const index = guidance ? input.indexOf('>') : -1
    if (index < 0) {
      if (issue?.line !== undefined && issue.line >= 0) focus(issue.line)
      else area.current?.focus()
      return
    }
    focus(input.slice(0,index).split('\n').length - 1, index)
    area.current?.setSelectionRange(index, index + 1)
  }
  const message = !accepted && (busy || !value) ? notice : ''
  const range = probe?.affected !== undefined ? probe.affected + '/' + probe.total + ' rows' : undefined
  const broken=value?.pass||['chart','star1','star2','star3','xp','scroll'].includes(phase)
  const guardian = broken
    ? 'The path is lit. Until next time!'
    : value?.pass === false
      ? 'Compare the two results.'
      : guarded
        ? 'Check which rows your spell affects.'
        : issue
          ? 'Check the table schema.'
          : valid
            ? 'The circle is ready. Try your spell!'
            : 'I’ll watch over the scroll.'
  const atEnd = id === missions.length - 1
  const nextMap = mapAt(Math.min(id + 1, 11))
  const stats = rank(sum(book.best))
  const entry = '/guild/book/' + mission.cards[0]
  const missionName = num(id) + ' ' + mission.title
  return (
    <div
      data-trial={id + 1} data-phase={phase} data-spell={compiled.primary} data-busy={busy}
      className={
        'g-trial-wrap area-' +
        region +
        (value?.pass ? ' passed' : '') +
        (value?.pass === false ? ' missed' : '')
      }
    >
      <div className="g-mission-line">
        <Link to={mapAt(id)} aria-label="Star Map">
          <ArrowLeft size={16} />
          <span><span className="g-map-prefix">Star </span>Map</span>
        </Link>
        <h1 tabIndex={-1}>
          <small>{regions[region].name} / </small>
          {missionName}
        </h1>
        <Stars n={book.best[id]} />
      </div>
      <button className="g-skip" onClick={() => area.current?.focus()}>Skip to editor</button>
      <button className="g-skip" onClick={() => {setTab(1); echo.current?.focus()}}>Skip to results</button>
      <div className="g-station" data-tab={tab}>
        <Scroll id={id} draft={draft} hint={hint} openHint={hintAt} />
        <div className="g-desk">
          <section className="g-panel g-write">
            <div className="g-bar">
              <h2>
                <Feather size={19} />
                Spell Editor
              </h2>
              <button disabled={!!busy} onClick={() => ask(true)}>
                <RotateCcw size={14} />
                Reset
              </button>
            </div>
            <Editor
              {...{ input, change, area, active, light, compiled, issue, insert, valid, link, cursor }}
              busy={!!busy}
              compose={compose}
              cast={time => execute('cast', time)}
            />
            <div className="g-sr" role="status" aria-atomic="true">
              {pending===2?'SQL engine loading. You can write now. Only your draft will be checked.':notice && !accepted ? notice + ' ' + guidance : !composing && !busy && !value?.pass && probe ?
                issue ? issue.message + (range ? ' Affects ' + range + '. No changes made.' : '') : (compiled.warning || 'Ready to cast. Not graded yet.') : ''}
            </div>
            <div id="cast-status" className={'g-lint ' + (statusSymbol === 'error' ? 'bad' : '')} data-symbol={statusSymbol}>
              <Glyph name={statusSymbol} />
              <span>
                {busy ? (busy === 'cast' ? (phase==='wait'?'Waiting for a verdict':broken?'Seal broken · Tallying rewards':'Submitted · Grading') : 'Reading practice data…') :
                  composing ? 'Composing text' : !input.trim() ? 'Write a spell or type SQL.' :
                  pending===2 ? 'SQL engine loading. You can write now. Only your draft will be checked.' :
                  pending===1 ? 'Loading and checking…' :
                  value?.pass ? 'Trial cleared · Results available' :
                  value?.pass === false ? 'Cast failed · ' + (guidance || 'Compare the expected and actual results.') :
                  issue
                  ? (guarded ? 'Blocked · ' : '') + (id === 0 && detail ? detail[0] : notes[issue.code][0]) + ' · ' + issue.message
                  : compiled.warning ||
                    (!probe
                      ? 'Checking spell…'
                      : probe.affected !== undefined
                        ? 'Preview · Affects ' + range + ' · Ready to test'
                        : 'Ready to cast · Not graded yet')}
                {!busy && !value?.pass && issue?.code === 'RANGE' &&
                  (range ? ' Affects ' + range + ' · No changes made' : probe ? ' Scope unknown · No changes made' : ' Checking in read-only mode…')}
              </span>
            </div>
            {before!==undefined && <button className="g-stop" disabled={!!busy} onClick={()=>{ change(before); area.current?.focus() }}>Undo slot</button>}
            <div className="g-line-info">Line {active + 1} · {compiled.lines[active] || 'Empty'}</div>
            {message && <p className="g-interrupt">{message}</p>}
            {busy && !accepted && <button className="g-link g-stop" onClick={stop}>Stop query</button>}
          </section>
          <section ref={echo} tabIndex={-1} aria-label="Mirror, results and insights" className="g-panel g-echo">
            <div className="g-bar">
              {[3,0,1,2].map(i => (
                <button key={i} className={i === 3 ? 'g-tray-tab' : undefined}
                  aria-pressed={i === tab} onMouseDown={keepEditor} onClick={() => {
                    if (i === 2) viewIssue()
                    else setTab(i)
                    if (id === 0 && matchMedia(narrow).matches && document.activeElement !== area.current) {
                      requestAnimationFrame(() => echo.current?.scrollIntoView({ block: 'nearest' }))
                    }
                  }}>
                  {tabs[i]}
                </button>
              ))}
            </div>
            {tab === 3 ? null : tab === 0 ? (
              <Mirror {...{compiled,link,ghost}} preview={previewSlot}/>
            ) : tab === 1 ? (
              <Results value={value} ordered={mission.ordered} guidance={guidance} locate={locate} />
            ) : (
              <Diagnostics
                key={input}
                {...{link,ghost,code,detail}}
                preview={previewSlot}
                compiled={compiled}
                value={value ?? probe}
                issue={issue}
                locate={locate}
              />
            )}
          </section>
          <div className="g-actions" aria-label="Spell actions">
            {busy==='cast' && phase!=='idle' ? (
              <div className="g-performing">
                <span>{phase==='wait'?'Grading':phase==='release'?compiled.primary+' · Released':phase==='hit'||phase==='drain'?'Guardian hit':broken?'Star Map revealed · Cleared':'Channeling'}</span>
                <button className="g-try" onClick={()=>scene.current?.skip()}>Skip animation</button>
                {!accepted&&<button className="g-try" onClick={stop}>Stop</button>}
              </div>
            ) : issue?.code === 'TIMEOUT' ? (
              <button className="g-dark" onClick={() => { set(undefined); notify(''); reload() }}>Reload and check</button>
            ) : value?.pass && reward ? (
              <button ref={review} className="g-gold" onClick={() => show(true)}>View rewards <ChevronRight size={17} /></button>
            ) : (
              <>
                <button className="g-try" aria-disabled={!valid || !!busy} aria-describedby="cast-status" onMouseDown={keepEditor} onClick={e => execute('try', e.timeStamp)}>
                  <Glyph name={!valid && !busy ? 'lock' : 'try'} />{busy === 'try' ? 'Testing' : 'Test'}
                </button>
                {sealTarget ? (
                  <button className="g-gold" onClick={() => { if (!busy) openSeal(true) }}>
                    <Shield size={18} />Safety check
                  </button>
                ) : guarded ? (
                  <button className="g-gold bound" onClick={() => {viewIssue(); echo.current?.focus()}}>
                    <Link2 size={18} />Why blocked?
                  </button>
                ) : issue ? (
                  <button className="g-gold" onClick={() => {
                    viewIssue()
                    if (id === 0 && matchMedia(narrow).matches) requestAnimationFrame(revealFeedback)
                    else locate()
                  }}>Find issue</button>
                ) : (
                  <button className="g-gold" aria-disabled={!valid || !!busy} aria-describedby="cast-status" onMouseDown={keepEditor} onClick={e => execute('cast', e.timeStamp)}>
                    <Glyph name={!valid && !busy ? 'lock' : 'cast'} />{busy === 'cast' ? 'Grading' : 'Cast'}
                    <kbd aria-hidden="true">Ctrl ↵</kbd>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        <section className="g-panel g-enemy">
          <Portrait region={region} />
          {phase==='release' && <div className="g-burst"><Rune word={compiled.primary}/>
            {particles&&!trimmed&&!lite&&!quiet && Array.from({length:matchMedia(narrow).matches?3:5},(_,i)=>
              <i key={i} style={{'--angle':(i*72)+'deg'} as React.CSSProperties}/>)}
          </div>}
          <div className="g-enemy-label">
            <strong>
              <Shield size={15} /> {regions[region].guard}
            </strong>
            <span>{broken ? 'Seal broken 0/1' : 'Guarding 1/1'}</span>
          </div>
          <progress max={1} value={broken ? 0 : 1} aria-label="Guardian seal" />
          <p>{guardian}</p>
          {broken && reward && busy && <div className="g-arrival" aria-hidden="true">
            <span>Trial {num(id)} · {mission.title}</span>
            <Stars n={phase==='chart'?0:phase.startsWith('star')?Number(phase.slice(-1)):reward.stars}/>
            {['xp','scroll'].includes(phase)&& <b>XP +{reward.gained*20}</b>}
            {phase==='scroll'&&<span>Open reward scroll</span>}
          </div>}
        </section>
        <section className="g-panel g-deck">
          <div className="g-bar">
            <h2>
              <Layers3 size={19} />
              Spell Cards
            </h2>
            <Link to={entry} state={{ back: gate(id) }}>
              <BookOpen size={16} />
              Grimoire
            </Link>
          </div>
          <div className="g-row-cards">
            {mission.cards.map((k) => (
              <button
                key={k}
                disabled={!!busy}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', k)}
                onClick={() => insert(k)}
                onFocus={() => look(k)}
                onMouseEnter={() => look(k)}
                onMouseLeave={() => look(undefined)}
                onBlur={() => look(undefined)}
                style={{ '--spell': spellInk(k) } as React.CSSProperties}
              >
                <Rune word={k} size={24} />
                <span>
                  {spell(k)[1]}
                  <code>{k}</code>
                </span>
                {['DROP', 'DELETE', 'UPDATE'].includes(k) && (
                  <><Shield size={15} /><span className="g-sr">{k === 'DROP' ? 'Verification required' : 'Filter required'}</span></>
                )}
              </button>
            ))}
          </div>
          <p>
            {preview
              ? '【' + spell(preview)[1] + '】' + spell(preview)[3]
              : 'Click or drag a spell card, or type SQL.'}
          </p>
          {preview && (
            <code className="g-template">
              【{spell(preview)[1]}】{spell(preview)[4]}
            </code>
          )}
        </section>
      </div>
      {repair && ghost && (
        <Dialog label="Preview slot" close={()=>propose(false)}>
          <h2>Preview slot</h2>
          <p>Insert an empty {ghost} slot. Fill in the {ghost==='FROM'?'table name':'condition'} yourself. No SQL will run.</p>
          <pre>{fixed}</pre>
          <button className="g-dark" onClick={()=>{
            change(fixed)
            remember(input)
            propose(false)
            requestAnimationFrame(()=>focus(fixed.slice(0,at+template.length).split('\n').length-1,at+template.length))
          }}>Insert slot</button>
          <button className="g-link" data-focus onClick={()=>propose(false)}>Cancel</button>
        </Dialog>
      )}
      {sealOpen && (
        <Dialog label="Drop the old log?" extra="g-seal-dialog" close={cancelSeal}>
          <h2>Drop the old log?</h2>
          <p id="seal-consequence">This will drop <b>old_log</b> and {backup ? 'all ' + backup.total + ' rows' : 'all its rows'} from this trial’s practice database.</p>
          <Circle link={link} primary="DROP"/>
          <div className="g-seal">
            <button className="g-dark" disabled={!!busy || !!backup} onClick={backupNow}>
              {busy ? 'Backing up…' : backup ? 'Backup ready · ' + backup.total + ' rows' : '1. Create trial backup'}
            </button>
            {backup && <a href={backup.url} download="old_log-backup.sqlite">Download backup again</a>}
            <label>2. Verify row count
              <input disabled={!backup || !!busy} aria-label="Row count" inputMode="numeric" autoComplete="off"
                value={count} onChange={e => verify(e.target.value)} aria-invalid={!!count && !countOK} />
            </label>
            <label>3. Confirm table name
              <input disabled={!backup || !!busy} aria-label="Table name" autoComplete="off" spellCheck={false}
                value={trueName} onChange={e => sign(e.target.value)} aria-invalid={!!trueName && trueName !== 'old_log'} />
            </label>
          </div>
          <p role="status">{!backup ? 'Create a backup, verify the row count and type the table name.' : !countOK
            ? count ? 'Row count mismatch. Check the backup and try again.' : 'Enter the row count from the backup.'
            : !confirmed ? 'Type old_log exactly, including the underscore.' : 'All checks passed. The table is still intact.'}</p>
          <div className="g-confirm-actions">
            <button data-focus className="g-link" onClick={cancelSeal}>Cancel</button>
            <button className="g-dark g-danger" disabled={!confirmed || !!busy}
              aria-describedby="seal-consequence"
              onKeyDown={e => {if (e.ctrlKey || e.metaKey || e.repeat) e.preventDefault()}}
              onClick={e => execute('confirm-drop', e.timeStamp)}>
              <Glyph name={confirmed ? 'drop' : 'lock'} />Confirm drop
            </button>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog label="Reset trial" close={() => ask(false)}>
          <h2>Reset this trial?</h2>
          <p>Reset the draft, practice data and hints for this run. Your stars and mastery stay intact.</p>
          <button className="g-dark" onClick={restart}>
            Reset this trial
          </button>
          <button data-focus className="g-link" onClick={() => ask(false)}>
            Cancel
          </button>
        </Dialog>
      )}
      {reward && report && (
        <Dialog label="Trial Cleared" extra={'g-reward ' + (isBoss(id) ? 'g-boss' : '')} close={closeReport}>
          <div className="g-flourish">
            <span />
            {missionName}
            <span />
          </div>
          <div className="g-chart-mini" aria-label="Star Map progress">{book.best.map((score,n)=><span key={n} className={n===id?'here':score?'won':''}>{num(n)}</span>)}</div>
          <Stars n={reward.stars} />
          <h2 data-focus tabIndex={-1} aria-describedby="reward-summary reward-lesson">{atEnd ? 'Starlight Returns to the Kingdom' : isBoss(id) ? regions[region].name + ' Restored' : 'Trial Cleared'}</h2>
          {isBoss(id) && !atEnd && (
            <p>
              {reward.first ? 'New region unlocked' : 'Next stop'} · {regions[region + 1].name}
            </p>
          )}
          <div id="reward-summary">
            <p>{reward.first?'First clear':reward.gained?'New best · +'+reward.gained+' ★':'Best score retained'}</p>
            <b>This run {reward.stars}/3 · Best {book.best[id]}/3 · XP +{reward.gained * 20}</b>
            <p>Lv. {stats.level} {stats.title} · {stats.xp % 100}/100 XP</p>
            {reward.stars < 3 && <p>Hints used · {draft.hints.map(i => hints[i]).join(', ')}. This run was capped at {reward.stars} ★.</p>}
            {unsaved && <p>Progress could not be saved. Keep this tab open and do not refresh.</p>}
            <span className="g-sr">{atEnd ? 'Return to the Star Map to replay.' : 'You can continue your adventure.'}</span>
          </div>
          <progress max="100" value={stats.xp % 100} aria-label="Level progress" />
          <p>
            {stats.level > rank(reward.previous).level ? 'Level up! ' : ''}Failed attempts {draft.fails} · Hints{' '}
            {draft.hints.length}
          </p>
          <div className="g-lesson" id="reward-lesson">
            <strong>
              <Sparkles size={16} />
              {spell(mission.cards[0])[1]} · {mission.cards[0]}
            </strong>
            {mission.rule}
          </div>
          <button className="g-dark" onKeyDown={e=>{if(e.repeat)e.preventDefault()}} onClick={() => navigate(nextMap, { state: reward.first ? { won: id } : undefined })}>
            {atEnd ? 'Back to map' : 'Continue'}
            <ChevronRight size={17} />
          </button>
          <div>
            <button className="g-link" onClick={closeReport}>View results</button>
            {unsaved && <button className="g-link" onClick={retrySave}>Retry save</button>}
            <button className="g-link" onClick={restart}>
              {book.best[id] === 3 ? 'Replay trial' : 'Try for 3 stars'}
            </button>
            <Link className="g-link" to={entry} state={{ back: gate(id) }}>
              Open Grimoire
            </Link>
          </div>
        </Dialog>
      )}
    </div>
  )
}
