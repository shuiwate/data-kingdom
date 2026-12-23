import type {Word} from './world'
import {silence, type Sound} from './sound'

// Times relative to confirmed release, never to a guessed reply.
export const beats={release:0,hit:250,drain:340,chart:440,star1:550,star2:620,star3:690,xp:760,scroll:900,complete:1100} as const
export type Phase='idle'|'start'|'chant'|'wait'|'blocked'|'timeout'|keyof typeof beats
type Options={
  primary:Word; groups:number; quiet:boolean; lite:boolean; cue:Sound
  phase:(p:Phase)=>void; downgrade:(message:string)=>void; trim:()=>void; last:{current:boolean}
}
export function frameGuard(budget:number){
  let streak=0,elapsed=0,total=0,slow=0
  return (delta:number)=>{
    elapsed+=delta
    total++
    if(delta>budget+.5){slow++;streak++}else streak=0
    const lite=elapsed>=1000 && slow/total>.25
    if(elapsed>=1000)elapsed=total=slow=0
    return {trim:streak>=3,lite}
  }
}
export function sequence(options:Options){
  const origin=performance.now()
  const timers=new Set<number>()
  let frame=0, previous=0, trimmed=false, done=false, skipped=false
  let resolved:(()=>void)|undefined
  let current:Phase='start'
  const monitor=frameGuard(matchMedia('(max-width:760px)').matches?1000/30:1000/60)
  function set(phase:Phase){
    current=phase
    options.phase(phase)
  }
  function tick(now:number){
    if(done||skipped||document.hidden||current==='wait') return
    if(previous){
      const result=monitor(now-previous)
      if(result.trim&&!trimmed){
        options.trim()
        trimmed=true
        if(options.last.current)options.downgrade('Frame drops during two consecutive casts.')
      }
      if(result.lite){
        options.downgrade('Over a quarter of frames were slow.')
        options.trim()
        return
      }
    }
    previous=now
    frame=requestAnimationFrame(tick)
  }
  function at(time:number,fn:()=>void){
    const id=window.setTimeout(()=>{timers.delete(id);if(!done&&!skipped)fn()},Math.max(0,time-performance.now()))
    timers.add(id)
  }
  function clear(){
    timers.forEach(id=>clearTimeout(id))
    timers.clear()
    cancelAnimationFrame(frame)
    previous=0
  }
  function finish(){
    if(done)return
    done=true
    clear()
    if(!options.quiet&&!options.lite&&!skipped) options.last.current=trimmed
    set('idle')
    resolved?.()
  }
  function skip(){
    if(done)return
    skipped=true
    clear()
    silence()
    if(resolved)finish()
    else set('wait')
  }
  function accept(stars:number,up:boolean,show:()=>void){
    if(done||resolved)return
    resolved=show
    if(options.quiet||skipped||document.hidden){
      if(!skipped&&!document.hidden)options.cue('upgrade')
      finish()
      return
    }
    const release=Math.max(origin+400,performance.now())
    for(const [name,offset] of Object.entries(beats)){
      const phase=name as keyof typeof beats
      at(release+offset,()=>{
        if(phase==='complete'){finish();return}
        if(phase.startsWith('star')){
          const n=Number(phase.slice(-1))
          if(n>stars)return
          options.cue(up&&n===stars?'upgrade':'star',n-1)
        }
        if(phase==='release'){
          if(current==='wait'&&!options.lite)frame=requestAnimationFrame(tick)
          options.cue('release',options.primary)
        }
        if(phase==='hit'||phase==='scroll')options.cue(phase)
        set(phase)
      })
    }
  }
  function reject(timeout:boolean){
    clear()
    silence('spell')
    if(!skipped)options.cue(timeout?'timeout':'error')
    if(options.quiet||skipped){finish();return}
    set(timeout?'timeout':'blocked')
    at(performance.now()+(timeout?120:180),finish)
  }
  if(!options.quiet){
    options.cue('start')
    set('start')
    if(!options.lite)frame=requestAnimationFrame(tick)
    for(let i=0;i<Math.min(options.groups,3);i++){
      at(origin+120+i*80,()=>{set('chant');options.cue('chant')})
    }
    at(origin+400,()=>{
      if(!resolved){
        set('wait')
        cancelAnimationFrame(frame)
        previous=0
      }
    })
  }
  return {accept,reject,skip,settings:options,stop(){
    if(!done){done=true;clear();silence('spell')}
  }}
}
