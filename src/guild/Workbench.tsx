import { useEffect, useRef, useState, type RefObject } from 'react'
import type { QueryExecResult } from 'sql.js'
import { Eye, Link2, Play, Sparkles } from 'lucide-react'
import { spell, type Word } from './world'
import { spellInk } from './spellStyle'
import { Circle, type Linkage } from './Notation'
import { selectionAt, replaySteps } from './trace'
import { feedback, type Explanation } from './diagnosis'
import type { Compiled, Problem } from './compiler'
import type { Verdict } from './judge'
import { compareResults } from './comparison'
import { useGuild } from './state'

type ScriptProps = {
  input: string
  change: (s: string) => void
  area: RefObject<HTMLTextAreaElement | null>
  active: number
  light: (n: number) => void
  compiled: Compiled
  issue?: Problem
  busy: boolean
  insert: (word: Word, line?: number) => void
  cast: (time: number) => void
  valid: boolean
  link: Linkage
  cursor: (pos:number)=>void
  compose: (active: boolean) => void
}
export function Editor({
  input,
  change,
  area,
  active,
  light,
  compiled,
  issue,
  busy,
  insert,
  cast,
  compose,
  link,
  cursor,
}: ScriptProps) {
  const [offset, scroll] = useState(0)
  const [horizontal,pan]=useState(0)
  const [drop, mark] = useState(-1)
  const lines = input.split('\n')
  const at = (y: number) =>
    Math.max(
      0,
      Math.min(
        lines.length,
        Math.floor((y - (area.current?.getBoundingClientRect().top ?? 0) + offset - 12) / 36),
      ),
    )
  const current = () => {
    const pos=area.current?.selectionStart??0
    cursor(pos)
    link.mark(-1)
    light(input.slice(0,pos).split('\n').length - 1)
  }
  const highlighted=link.parts[link.selected]?.source
  const over = (e:React.MouseEvent<HTMLTextAreaElement>) => {
    if(e.buttons) return
    const y=at(e.clientY)
    const el=e.currentTarget
    const ctx=document.createElement('canvas').getContext('2d')
    if(!ctx||!lines[y]) return
    const style=getComputedStyle(el)
    ctx.font=style.font
    const x=e.clientX-el.getBoundingClientRect().left-el.clientLeft-parseFloat(style.paddingLeft)+el.scrollLeft
    let lo=0,hi=lines[y].length
    while(lo<hi){
      const mid=Math.floor((lo+hi)/2)
      if(ctx.measureText(lines[y].slice(0,mid+1)).width<x) lo=mid+1
      else hi=mid
    }
    link.mark(selectionAt(link.parts,lines.slice(0,y).reduce((n,l)=>n+l.length+1,0)+lo))
  }
  const handle = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      if (!busy && !e.repeat) cast(e.timeStamp)
    }
  }
  const bad = issue?.line ?? (issue?.code === 'RANGE' ? compiled.words.indexOf('WHERE') : -1)
  return (
    <div className="g-script"><div className="g-textbox">
      {issue?.code === 'RANGE' || issue?.code === 'SEAL' ? (
        <div className="g-chain" aria-hidden="true">
          <Link2 size={33} />
        </div>
      ) : null}
      <div className="g-lines" aria-hidden="true" style={{ transform: 'translateY(-' + offset + 'px)' }}>
        {[...lines, ''].map((line, i) => (
          <div
            key={i}
            className={[
              i === active && i < lines.length ? 'active' : '',
              i === drop ? 'drop' : '',
              issue && bad === i ? 'bad' : '',
            ].join(' ')}
            style={{ borderColor: compiled.words[i] ? spellInk(compiled.words[i]!) : undefined }}
          >
            <span>{i + 1}</span>
            {!line && i === lines.length && issue?.code === 'TABLE' && !compiled.keys.includes('FROM') && (
              <em>+ 【Trace】table</em>
            )}
          </div>
        ))}
      </div>
      <div className="g-code-viewport">
        {highlighted && <pre className="g-source-mark" aria-hidden="true" style={{transform:'translate('+(-horizontal)+'px,'+(-offset)+'px)'}}>{input.slice(0,highlighted[0])}<mark>{input.slice(...highlighted)}</mark></pre>}
        <textarea
          ref={area}
          value={input}
          onChange={(e) => change(e.target.value)}
          onCompositionStart={() => { if (!busy) compose(true) }}
          onCompositionEnd={() => { if (!busy) compose(false) }}
          onKeyDown={handle}
          aria-describedby="cast-status"
          aria-invalid={!!issue && issue.code !== 'TIMEOUT'}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          onSelect={current}
          onKeyUp={current}
          onClick={current}
          onScroll={(e) => {scroll(e.currentTarget.scrollTop);pan(e.currentTarget.scrollLeft)}}
          onMouseMove={over}
          onMouseLeave={()=>link.mark(-1)}
          aria-label="Spell Editor"
          spellCheck={false}
          autoComplete="off"
          wrap="off"
          aria-readonly={busy}
          onBeforeInput={e => { if (busy) e.preventDefault() }}
          maxLength={5000}
          onDragOver={(e) => {
            e.preventDefault()
            mark(at(e.clientY))
          }}
          onDragLeave={() => mark(-1)}
          onDrop={(e) => {
            e.preventDefault()
            mark(-1)
            insert(e.dataTransfer.getData('text/plain') as Word, at(e.clientY))
          }}
          placeholder="Write a spell or type SQL"
        />
      </div>
    </div>
    <Circle link={link} primary={compiled.primary}/>
    </div>
  )
}

type Marks = ReturnType<typeof compareResults>['left']

function Grid({ data, marks, label }: { data: QueryExecResult; marks?: Marks; label: string }) {
  const rowMarks = marks?.rows.size ? marks.rows : undefined
  return (
    <div className="g-grid" tabIndex={0} role="region" aria-label={label + ', scrollable'}>
      <table aria-label={label + ', ' + data.values.length + (data.values.length === 1 ? ' row, ' : ' rows, ') + data.columns.length + (data.columns.length === 1 ? ' column' : ' columns')}>
        <thead>
          <tr>
            {rowMarks && <th scope="col">Diff</th>}
            {data.columns.map((col, i) => (
              <th key={i} scope="col" className={marks?.columns.includes(i) ? 'diff' : ''}>
                {marks?.columns.includes(i) && '≠ '}{col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.values.map((row, r) => (
            <tr key={r} className={marks?.rows.has(r) ? 'diff' : ''} data-difference={marks?.rows.get(r)}>
              {rowMarks && <th scope="row">{rowMarks.get(r) === 'Missing' ? '− Missing' : rowMarks.get(r) === 'Extra' ? '＋ Extra' : rowMarks.has(r) ? '≠ ' + rowMarks.get(r) : '—'}</th>}
              {row.map((v, i) => (
                <td key={i} className={typeof v === 'number' ? 'number' : ''}>
                  {v === null ? <em>NULL</em> : v === '' ? "''" : v === 'NULL' ? "'NULL'" : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!data.values.length && <p>No rows returned. Column names are shown for comparison.</p>}
    </div>
  )
}

export function Results({ value, ordered, guidance, locate }: {
  value?: Verdict
  ordered?: boolean
  guidance?: string
  locate: () => void
}) {
  if (!value?.result)
    return <div className="g-empty"><Eye />Test a spell to see its rows and columns here.</div>
  const { wanted, result, time } = value
  const diff = wanted && compareResults(wanted, result, ordered)
  function navigateDiff(step:number,button:HTMLElement){
    const root=button.closest('.g-results')!
    const cells=Array.from(root.querySelectorAll<HTMLElement>('tr.diff, th.diff:not(tr.diff th)'))
    if(!cells.length)return
    const prev=cells.findIndex(el=>el.hasAttribute('aria-current'))
    const current=cells[(prev<0?(step>0?0:cells.length-1):(prev+step+cells.length)%cells.length)]
    cells.forEach(el=>el.removeAttribute('aria-current'))
    current.setAttribute('aria-current','true')
    current.tabIndex=-1
    current.focus({preventScroll:true})
    current.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  return (
    <div className="g-results">
      {diff && <strong>Spell Mismatch · {guidance || diff.summary || 'The results match. Check which core spell the trial requires.'}</strong>}
      <div>
        Rows {result.values.length} · Columns {result.columns.length} · {time} ms
        {value.pass === undefined ? ' · Test run · Unscored' : value.pass ? ' · Cleared' : ' · Failed attempts +1'}
        <button className="g-link g-locate" onClick={locate}>{guidance ? 'Find operator' : 'Back to editor'}</button>
      </div>
      {diff && !diff.equal && <div className="g-diff-nav">
        <button onClick={e=>navigateDiff(-1,e.currentTarget)}>Previous difference</button>
        <button onClick={e=>navigateDiff(1,e.currentTarget)}>Next difference</button>
      </div>}
      {value.evidence && <p>{value.evidence}</p>}
      <div className={wanted ? 'g-comparison' : ''}>
        {wanted && (
          <section>
            <b>Prophecy · Expected</b>
            <Grid data={wanted} marks={diff?.left} label="Expected" />
          </section>
        )}
        <section>
          {wanted && <b>Your spell · Actual</b>}
          <Grid data={result} marks={diff?.right} label="Actual result" />
        </section>
      </div>
    </div>
  )
}

export function Diagnostics({
  link, code, detail, preview, ghost,
  compiled,
  issue,
  value,
  locate,
}: {
  link:Linkage
  code?:keyof typeof feedback
  detail?: Explanation
  ghost?:string
  preview:()=>void
  compiled: Compiled
  issue?: Problem
  value?: Verdict
  locate: () => void
}) {
  const { quiet } = useGuild()
  const order = replaySteps(link.parts,compiled.primary)
  const [frame, seek] = useState(-1)
  const timer = useRef(0)
  useEffect(() => () => clearInterval(timer.current), [])
  const current = order[frame]?.index
  const highlight=link.mark
  useEffect(()=>{
    if (current!==undefined) highlight(current)
    return ()=>highlight(-1)
  },[current,highlight])
  useEffect(()=>{
    const pause=()=>{if(document.hidden)clearInterval(timer.current)}
    document.addEventListener('visibilitychange',pause)
    return ()=>document.removeEventListener('visibilitychange',pause)
  },[])
  function replay() {
    clearInterval(timer.current)
    if (quiet) {
      seek((frame + 1) % Math.max(1, order.length))
      return
    }
    seek(0)
    let i = 0
    if (!quiet)
      timer.current = window.setInterval(() => {
        i++
        if (i < order.length) seek(i)
        else clearInterval(timer.current)
      }, 1100)
  }
  return (
    <div className="g-diagnostics">
      {detail && code && (
        <div className="g-problem">
          <b>
            <Link2 size={18} />
            {detail[0]} · {value?.pass===false?'Cast failed':issue?'No failure recorded':'Caution · Can run'}
          </b>
          <p data-explanation={code}>{detail[1]}</p>
          <p>SQL insight · {detail[2]}</p>
          <p>{issue?.line!==undefined?'Line '+(issue.line+1)+' · ':''}{detail[3]}</p>
          {ghost && <button onClick={preview}>Preview slot</button>}
          {value?.affected !== undefined && (
            <p>
              Preview · {value.affected} / {value.total} rows affected. No changes made.
            </p>
          )}
          {issue && code !== 'QUERY_TIMEOUT' && (code === 'UNKNOWN_IDENTIFIER' && detail !== feedback[code] ?
            <details><summary>Technical details</summary><p>{issue.message}</p></details> :
            <p>{issue.message}</p>)}
          {issue?.code === 'RANGE' && value && value.affected === undefined &&
            <p>Scope unknown. Nothing was written. Compare id, owner or power to a constant, then check the row count.</p>}
          {issue?.code === 'SEAL' && <p>A normal cast cannot drop a table. Only the final trial lets you verify and drop old_log.</p>}
          <button onClick={locate}>Back to editor</button>
        </div>
      )}
      {!issue && <>
          <b>
            <Sparkles size={16} />
            {compiled.primary === 'SELECT' ? 'Logical query order' : 'Write steps'}
          </b>
          <p>
            {compiled.primary === 'SELECT'
              ? 'Replay follows the logical order of the clauses. Your text stays in place.'
              : 'Each run starts with a fresh practice copy.'}
          </p>
          <div className="g-playback">
            {order.map(({key:k,index}, i) => (
              <button
                key={index}
                onClick={() => {
                  clearInterval(timer.current)
                  seek(i)
                  link.mark(index)
                }}
                className={frame === i ? 'active' : ''}
              >
                {i + 1} {k}
              </button>
            ))}
          </div>
          {order[frame] && (
            <p>
              {spell(order[frame].key)[1]} · {spell(order[frame].key)[3]}
            </p>
          )}
          <button disabled={!order.length} onClick={replay}>
            <Play size={14} />
            {quiet ? 'Step through' : 'Replay'}
          </button>
        </>}
    </div>
  )
}
