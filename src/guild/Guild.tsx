import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  BookOpen,
  CircleHelp,
  Compass as Chart,
  Settings,
  ScrollText,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Context, defaults, next, rank, sum, type Prefs } from './state'
import { useLocalProgress } from './state/useLocalProgress'
import { guildRoute } from './routes'
import { mapAt, missions, num, regionOf } from './world'
import { Compass, Dialog } from './Art'
import { Cover, Atlas, type MapPosition } from './Journey'
import { Library, Journal } from './Library'
import {play, silence, closeAudio, adjustVolume, activateAudio, type Cue} from './sound'
import type { Word } from './world'
import './tokens.css'
import './guild.css'
import './edition.css'
import './styles/controls.css'
import './styles/home.css'
import './styles/map.css'
const Trial=lazy(()=>import('./Trial'))
const weakDevice=()=>{
  const device=navigator as Navigator & {deviceMemory?:number;connection?:{saveData?:boolean}}
  return (device.deviceMemory??8)<=2 || !!device.connection?.saveData
}

const hasChannels = (prefs: Prefs) => prefs.ambient || prefs.ui || prefs.spell
const isAudible = (prefs: Prefs) => prefs.sound && prefs.volume > 0 && hasChannels(prefs)

const pages: Record<string, string> = { map: 'Star Map', book: 'Grimoire', journal: 'Journal' }
export default function Guild() {
  const { book, update, prefs, change, unsaved, saveWarning, resetBook, retrySave } = useLocalProgress()
  const [reduce, setReduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [modal, show] = useState('')
  const [checked, check] = useState(false)
  const { page, arg, id, redirect, locked } = guildRoute(useParams()['*'] ?? '', next(book))
  const navigate = useNavigate()
  const location = useLocation()
  const inTrial = page === 'trial'
  const home = !page
  const mapPosition = useRef<MapPosition | null>(null)
  const [list, setList] = useState(false)
  // Changing the preview updates the deep link without stealing keyboard focus.
  const focusPath = page === 'map' ? '/guild/map' : location.pathname
  const title = pages[page] ?? (inTrial ? missions[id]?.title : 'Data Kingdom')
  const stars = sum(book.best)
  const { level, xp } = rank(stars)
  const [reason,protect] = useState('')
  const [noAudio,unavailable] = useState(false)
  const lite=!!reason || prefs.quality==='lite' || (prefs.quality==='auto' && weakDevice())
  const quiet = prefs.quiet || reduce
  const cue=useCallback((event:Cue,variant?:Word|number)=>{
    if(event==='enter'||event==='region'){
      if(lite||quiet||inTrial)return
    }
    play(prefs,event,variant,()=>unavailable(true))
  },[prefs,lite,quiet,inTrial])
  const soundOn = isAudible(prefs)
  const soundLabel = soundOn ? 'Sound On' : 'Sound Off'
  function beginSound(settings: Prefs, preview = false) {
    if (!isAudible(settings) || document.hidden) return
    const failed = () => unavailable(true)
    const first = activateAudio(failed)
    if (!first && !preview) return
    if (first) unavailable(false)
    if (home || preview) play(settings, 'unlock', undefined, failed)
    if (!reduce && !settings.quiet && !lite && (home || page === 'map')) {
      play(settings, 'enter', home ? undefined : regionOf(id), failed)
    }
  }
  const onGesture = useEffectEvent((event: Event) => {
    // A first tap on mute must not make the very sound it is disabling.
    if (event.target instanceof Element && event.target.closest('[data-sound-control]')) return
    if (event instanceof KeyboardEvent && (event.repeat || event.isComposing)) return
    beginSound(prefs)
  })
  useEffect(() => {
    const events = ['pointerdown', 'touchend', 'click', 'keydown']
    for (const name of events) document.addEventListener(name, onGesture, { capture: true, passive: true })
    return () => {
      for (const name of events) document.removeEventListener(name, onGesture, true)
      closeAudio()
    }
  }, [])
  const sound = () => {
    const updated = { ...prefs, sound: !soundOn, soundChosen: true }
    if (soundOn) silence()
    else {
      if (!updated.volume) updated.volume = defaults.volume
      if (!hasChannels(updated)) updated.ambient = updated.ui = updated.spell = true
      beginSound(updated, true)
    }
    change(updated)
  }
  const resetSettings = () => {
    silence()
    change(defaults)
    beginSound(defaults, true)
  }
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduce(media.matches)
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    const stopHidden = () => { if (document.hidden) silence() }
    document.addEventListener('visibilitychange',stopHidden)
    const original = document.title
    document.title = title + ' · SQL Adventurers’ Guild'
    const heading = document.querySelector<HTMLElement>('.guild main h1')
    if (heading) {
      heading.tabIndex = -1
      if (page) heading.focus({preventScroll:true})
    }
    window.scrollTo(0, 0)
    return () => {
      document.removeEventListener('visibilitychange',stopHidden)
      // Let the opening finish on the first map, including a fast prologue skip.
      if (home) silence('ui')
      else silence()
      document.title = original
    }
  }, [focusPath, page, title, home])
  const close = () => show('')
  const reset = () => {
    check(false)
    show('reset')
  }
  useEffect(() => {
    if (home) mapPosition.current = null
    if ((!home && page !== 'map') || lite || quiet) silence('ambient')
  }, [home, page, lite, quiet])
  const fromMap = location.state?.mapNode
  const mapIndex = inTrial || page === 'map' ? id : Number.isInteger(fromMap) && missions[fromMap] ? fromMap : next(book)
  const nav = [
    ['map', mapAt(mapIndex), Chart],
    ['book', '/guild/book', BookOpen],
    ['journal', '/guild/journal', ScrollText],
  ] as const
  return (
    <Context.Provider value={{ book, update, cue, quiet, reset, unsaved, retrySave, lite, protect, particles:prefs.particles }}>
      <div className={'guild g-' + (page || 'cover') + (quiet ? ' g-quiet' : '') + (prefs.simple ? ' g-simple' : '') + (lite?' g-lite':'') + (prefs.scenery&&!quiet&&!lite?' g-atmosphere':'')}>
        <button className="g-skip" onClick={() => document.querySelector<HTMLElement>('.guild main h1')?.focus()}>Skip to main content</button>
        <header className="g-hud">
          {!home && (
            <Link className="g-brand" to="/guild" aria-label="Data Kingdom · Return to the guild">
              <Compass size={43} />
              <span>Data Kingdom</span>
            </Link>
          )}
          {!home && (
            <nav aria-label="Guild navigation">
              {nav.map(([key, to, Icon]) => (
                <Link
                  key={key}
                  to={to}
                  state={inTrial ? { back: location.pathname } : { mapNode: mapIndex }}
                  aria-current={key === page ? 'page' : undefined}
                >
                  <Icon size={18} />
                  {pages[key]}
                </Link>
              ))}
            </nav>
          )}
          <div className="g-tools">
            {!home && (
              <>
                <span className="g-level" title={xp + ' XP'}>
                  Lv. {level}
                  <progress aria-label="Level progress" max="100" value={xp % 100} />
                </span>
                <span className="g-total">
                  <Star size={17} fill="currentColor" /> {stars}<span className="g-sr">{stars === 1 ? ' star' : ' stars'}</span>
                </span>
              </>
            )}
            <button
              className="g-icon g-sound-toggle"
              data-sound-control=""
              onClick={sound}
              aria-pressed={soundOn}
              aria-label={soundLabel}
              title={soundLabel}
            >
              {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
              <span>{soundLabel}</span>
            </button>
            <button className="g-icon" onClick={() => show('settings')} aria-label="Settings" title="Settings">
              <Settings />
            </button>
            {home && (
              <button className="g-help" aria-label="How to Play" onClick={() => show('help')}>
                <CircleHelp size={19} />
                <span className="g-long-label">How to Play</span><span className="g-short-label">Help</span>
              </button>
            )}
          </div>
        </header>
        {reason && <div className="g-protect" role="status">Effects reduced. Your progress is safe. {reason}</div>}
        {noAudio && <div role="status">Audio unavailable. All cues are also shown as text.</div>}
        {saveWarning && (
          <div role="alert">
            {saveWarning}
            <button onClick={retrySave}>Retry save</button>
          </div>
        )}
        <main>
          {home ? (
            <Cover />
          ) : page === 'map' ? (
            <Atlas selected={id} position={mapPosition} simple={prefs.simple} list={list} setList={setList} />
          ) : inTrial ? (
            <Suspense fallback={<div className="g-loading" role="status">Preparing your trial…</div>}>
              <Trial id={id} key={id} />
            </Suspense>
          ) : page === 'book' ? (
            <Library initial={arg} key={arg} />
          ) : page === 'journal' ? (
            <Journal />
          ) : (
            <Navigate replace to={redirect ?? mapAt(next(book))} state={locked == null ? undefined : { locked }} />
          )}
        </main>
        {modal && (
          <Dialog
            label={modal === 'settings' ? 'Settings' : modal === 'help' ? 'How to Play' : 'Start over'}
            close={close}
          >
            {modal === 'settings' ? (
              <>
                <h2>Observatory Settings</h2>
                <label data-sound-control="">
                  <input type="checkbox" checked={soundOn} onChange={sound} />
                  {soundLabel}
                </label>
                <label>Volume {prefs.volume}%
                  <input type="range" min={0} max={100} value={prefs.volume} onChange={e=>{
                    const volume = e.target.valueAsNumber
                    adjustVolume(volume)
                    change({...prefs,volume})
                  }}/>
                </label>
                {(['ambient','ui','spell'] as const).map((key,i)=><label key={key}>
                  <input type="checkbox" checked={prefs[key]} onChange={()=>{
                    silence(key)
                    change({...prefs,[key]:!prefs[key]})
                  }}/>{['Ambience','Typing and interface','Spells and feedback'][i]}
                </label>)}
                <label>Effects
                  <select value={prefs.quality} onChange={e=>{protect('');change({...prefs,quality:e.target.value})}}>
                    <option value="auto">Auto</option><option value="full">Standard</option><option value="lite">Lite FX</option>
                  </select>
                </label>
                <p>{quiet?'Reduced motion':lite?'Lite FX · '+(reason||'Reduced effects'):'Standard effects'}</p>
                {(['particles','scenery'] as const).map((key,i)=><label key={key}>
                  <input type="checkbox" disabled={quiet||lite} checked={prefs[key]&&!quiet&&!lite} onChange={()=>change({...prefs,[key]:!prefs[key]})}/>
                  {['Spell particles','Scene animations'][i]}
                </label>)}
                <label>
                  <input
                    type="checkbox"
                    disabled={reduce}
                    checked={quiet}
                    onChange={() => change({ ...prefs, quiet: !prefs.quiet })}
                  />
                  Reduce motion{reduce ? ' (system setting)' : ''}
                </label>
                <label>
                  <input type="checkbox" checked={prefs.simple} onChange={() => change({...prefs, simple: !prefs.simple})} />
                  Hide illustrations
                </label>
                <p>
                  Local save · Trial {num(next(book))} · {stars} stars
                </p>
                <button className="g-dark" onClick={() => show('help')}>
                  <span className="g-long-label">How to Play</span><span className="g-short-label">Help</span>
                </button>
                <button className="g-link" data-sound-control="" onClick={resetSettings}>
                  Reset settings
                </button>
                <button className="g-link" onClick={reset}>
                  Reset progress
                </button>
              </>
            ) : modal === 'help' ? (
              <>
                <h2>Adventurer’s Guide</h2>
                <p>Pick a trial on the Star Map. Read your objective, then choose spell cards or type SQL. The Mirror translates each line as you write.</p>
                <pre>【Reveal】name → SELECT name{'\n'}【Trace】villagers → FROM villagers</pre>
                <p>Test your spell as often as you like. Cast submits it for grading. Only a cast that runs and misses the target counts as a failed attempt. You keep your stars.</p>
                <p>A Spark caps this run at 2 stars. A Path or Answer caps it at 1. Replay to earn all 3. Each new star earns 20 XP.</p>
                <button className="g-dark" onClick={close}>
                  Got it
                </button>
              </>
            ) : (
              <>
                <h2>Start Over?</h2>
                <p>This clears your local progress, stars, drafts, badges and spell mastery. Sound and display preferences stay as they are.</p>
                <label>
                  <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />
                  I understand this will erase my progress
                </label>
                <button
                  className="g-dark g-danger"
                  disabled={!checked}
                  onClick={() => {
                    resetBook()
                    close()
                    navigate('/guild', { replace: true })
                  }}
                >
                  Erase progress
                </button>
                <button data-focus className="g-link" onClick={close}>
                  Cancel
                </button>
              </>
            )}
          </Dialog>
        )}
      </div>
    </Context.Provider>
  )
}
