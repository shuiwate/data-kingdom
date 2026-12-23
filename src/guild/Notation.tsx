import {useEffect,useRef,useState} from 'react'
import type {Compiled} from './compiler'
import type {Slot,Span} from './trace'
import {Glyph} from './Art'
import sheet from './glyphs.svg?url'

export type Linkage = {
  parts:Span[]
  list:Slot[]
  selected:number
  caret:number
  mark:(n:number)=>void
  jump:(n:number,range?:[number,number])=>void
}

export function Circle({link,primary}:{link:Linkage; primary:string}){
  const {parts,list,selected,mark,jump}=link
  const active=parts[selected]?.owner
  const [open,expand]=useState(false)
  const step=360/list.length
  return <aside className="g-circle" aria-label="Spell structure">
    <svg viewBox="0 0 160 160" className="g-orbit" aria-hidden="true" onMouseLeave={()=>mark(-1)}>
      <use href={sheet+'#g-astrolabe'} width="160" height="160" opacity=".5"/>
      {list.map(({index,state,label,range},i)=>{
        const angle=i*step-88
        const linked=index>=0 && active===index
        return <g key={label} data-slot={label} data-state={state} className={linked?'linked':''}
          transform={'rotate('+angle+' 80 80)'} onMouseEnter={()=>mark(index)}
          onClick={()=>index>=0 && jump(index,range)}>
          <title>{label} · {state}</title>
          <circle cx="80" cy="80" r="64" pathLength={360} strokeDasharray={(step-4)+' '+(364-step)} stroke="currentColor" strokeWidth="20" opacity="0" fill="none"/>
          <circle cx="80" cy="80" r="64" pathLength={360}
            strokeDasharray={state==='Missing'||state==='Checking'?
              (state==='Missing'?'5 3 ':'1 3 ').repeat(Math.floor((step-4)/(state==='Missing'?8:4)))+'0 360':(step-4)+' '+(364-step)}
            stroke="currentColor" strokeWidth={state==='Optional'?1:5} fill="none"/>
          {linked && <circle cx="80" cy="80" r="55" pathLength={360} strokeDasharray={(step-4)+' '+(364-step)} stroke="currentColor" strokeWidth="3" fill="none"/>}
        </g>
      })}
      <use href={sheet+'#g-'+primary.toLowerCase()} x="62" y="62" width="36" height="36"/>
    </svg>
    <button type="button" className="g-slot-toggle" aria-expanded={open} onClick={()=>expand(!open)}>
      {primary==='DROP'?'DROP TABLE':primary} · {list.length} steps {open?'−':'＋'}
    </button>
    {open && <ol className="g-slot-list" onMouseLeave={()=>mark(-1)}>
      {list.map(({index,state,label,range},i)=><li key={label}>
        <button aria-disabled={index<0} onFocus={()=>mark(index)} onBlur={()=>mark(-1)}
          onMouseEnter={()=>mark(index)} onClick={()=>index>=0 && jump(index,range)}>
          {i+1} · {label} · {state}
        </button>
      </li>)}
    </ol>}
  </aside>
}

export function ColorSql({ text }: {text:string}){
  return <>{text.split(/('(?:''|[^'])*'|"(?:[^"]|"")*"|\b(?:SELECT|FROM|JOIN|ON|AS|WHERE|LIMIT|GROUP BY|ORDER BY|WITH|DESC|ASC|SUM|COUNT|INSERT|UPDATE|SET|DELETE|DROP|CREATE|INTO|TABLE|VALUES|DISTINCT|HAVING|AND|OR|\d+)\b)/gi).map((s,i)=>i%2?
    <b key={i} className={/^['"]/.test(s)?'string':/^\d/.test(s)?'literal':''}>{s}</b>:s)}</>
}

export function Mirror({compiled,link,ghost,preview}:{compiled:Compiled;link:Linkage;ghost?:string;preview:()=>void}){
  const [copied,copy]=useState('')
  const {parts,selected,mark,jump}=link
  const body=useRef<HTMLPreElement>(null)
  const drag=useRef([0,0])
  const caret=link.caret
  useEffect(()=>{
    const pre=body.current
    const item=pre?.querySelector<HTMLElement>('[data-index="'+caret+'"]')
    if(!pre||!item||!window.getSelection()?.isCollapsed)return
    const outer=pre.getBoundingClientRect(), inner=item.getBoundingClientRect()
    if(inner.left<outer.left || inner.left>outer.right-16)pre.scrollLeft+=inner.left-outer.left-12
    if(inner.top<outer.top || inner.top>outer.bottom-16)pre.scrollTop+=inner.top-outer.top-12
  },[caret])
  // Some browsers treat a focusable keyword as a button during a mouse drag.
  // Preserve native selection, including touch handles, and only fill a missing range on release.
  function finishSelection(e:React.PointerEvent<HTMLPreElement>){
    const selection=window.getSelection()
    if(e.pointerType!=='mouse'||!selection?.isCollapsed||!document.caretRangeFromPoint)return
    const [x,y]=drag.current
    if(Math.hypot(e.clientX-x,e.clientY-y)<5)return
    const anchor=document.caretRangeFromPoint(x,y)
    const tip=document.caretRangeFromPoint(e.clientX,e.clientY)
    if(anchor&&tip&&e.currentTarget.contains(anchor.startContainer)&&e.currentTarget.contains(tip.startContainer)){
      selection.setBaseAndExtent(anchor.startContainer,anchor.startOffset,tip.startContainer,tip.startOffset)
    }
  }
  const clear=useRef(0)
  useEffect(()=>()=>clearTimeout(clear.current),[])
  const {sql}=compiled
  async function clipboard(){
    try {
      await navigator.clipboard.writeText(sql)
      copy(ghost?'Copied. This statement is incomplete.':'SQL copied')
    } catch {copy('Select the SQL and copy it manually.')}
    clearTimeout(clear.current)
    clear.current=window.setTimeout(()=>copy(''),2800)
  }
  const offset = ghost==='FROM' ? parts.find(p=>p.depth===0 && ['WHERE','ORDER BY','LIMIT','GROUP BY','HAVING'].includes(p.key))?.sql[0] : undefined
  const placeholder=ghost && <span className="g-ghost" contentEditable={false}>
    ·· {ghost} 〈{ghost==='WHERE'?'condition':'table'}〉 · Missing {ghost==='WHERE'?'Ward':'Trace'}
  </span>
  return <div className="g-mirror">
    <button className="g-copy" aria-label="Copy SQL" onClick={clipboard}><Glyph name="hint-script" size={16}/>Copy</button>
    {copied && <p className="g-copied" role="status">{copied}</p>}
    <pre ref={body} onPointerUp={finishSelection} onCopy={e=>{
      const selection=window.getSelection()
      if(!selection?.rangeCount || selection.isCollapsed)return
      const fragment=selection.getRangeAt(0).cloneContents()
      fragment.querySelectorAll('.g-ghost').forEach(el=>el.remove())
      e.clipboardData.setData('text/plain',fragment.textContent??'')
      e.preventDefault()
    }} onMouseLeave={()=>mark(-1)} onPointerDown={e=>{drag.current=[e.clientX,e.clientY]}}>
      {!parts.length ? sql||'Write a spell to see its SQL here.' : parts.map((p,i)=>{
        const [a,b]=p.sql
        const first=parts[i-1]?.sql[1]??0
        const linked=selected>=0 && parts[selected]?.owner===p.owner
        return <span key={i}>{sql.slice(first,a)}{a===offset && placeholder}<span
          role="button" tabIndex={0} data-part={p.key} data-depth={p.depth} data-index={i}
          className={selected===i?'current':linked?'related':''}
          onMouseEnter={()=>{if(window.getSelection()?.isCollapsed)mark(i)}} onFocus={()=>mark(i)} onBlur={()=>mark(-1)}
          onClick={e=>{
            if(e.detail && (!window.getSelection()?.isCollapsed || Math.hypot(e.clientX-drag.current[0],e.clientY-drag.current[1])>5))return
            jump(i)
          }}
          onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();jump(i)}}}>
            <ColorSql text={sql.slice(a,b)}/>
          </span></span>
      })}
      {!!parts.length && sql.slice(parts[parts.length-1].sql[1])}
      {offset===undefined && placeholder}
      {!ghost && /\bWHERE\s*$/i.test(sql) && parts.at(-1)?.key==='WHERE' && <span className="g-ghost">〈condition〉</span>}
    </pre>
    {ghost && <button className="g-template-link" onClick={preview}>Preview {ghost==='FROM'?'Trace':'Ward'} slot</button>}
  </div>
}
