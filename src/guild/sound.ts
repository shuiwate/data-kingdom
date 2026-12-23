import type { Word } from './world'
import type { Prefs } from './state'

export type Group='ambient'|'ui'|'spell'
export const audioEvents={
  unlock:'ui',enter:'ambient',region:'ambient',page:'ui',note:'ui',clause:'ui',ready:'ui',
  typing:null,trial:'ui',start:'spell',chant:'spell',waiting:null,release:'spell',
  hit:'spell',error:'spell',lock:'spell',timeout:'spell',star:'spell',upgrade:'spell',scroll:'spell'
} as const
export type Cue=keyof typeof audioEvents
export type Sound=(event:Cue,variant?:Word|number)=>void
type Note=[number, number, number, number, ('sine'|'triangle'|'dust')?,number?]
const tones:Partial<Record<Word,Note[]>>={
  SELECT:[[0,523,255,.09],[90,784,245,.075],[180,1047,265,.06]],
  INSERT:[[0,2000,90,.06,'dust'],[0,440,270,.09],[120,659,370,.08]],
  UPDATE:[[0,2100,110,.08,'dust'],[140,392,230,.11,'triangle'],[140,784,200,.06]],
  DELETE:[[0,900,160,.075,'dust'],[80,659,440,.095,'sine',494]],
  CREATE:[[0,120,45,.08,'triangle'],[70,330,205,.09],[180,494,220,.075],[290,659,300,.07]],
  DROP:[[0,110,580,.1,'triangle',82],[10,1245,45,.07],[105,930,45,.06]]
}
const events:Partial<Record<Cue,Note[]>>={
  unlock:[[0,480,95,.045,'triangle',264]],page:[[0,780,100,.04,'dust'],[40,1300,165,.035,'dust']],
  note:[[0,420,65,.035,'triangle']],clause:[[0,784,75,.03]],ready:[[0,392,115,.035],[60,587,180,.04]],
  trial:[[0,650,90,.04,'dust']],start:[[0,256,45,.065,'triangle']],
  chant:[[0,1660,45,.06,'dust']],hit:[[0,540,65,.065,'dust']],
  error:[[0,196,185,.019,'triangle',147]],lock:[[0,190,105,.018,'triangle']],
  timeout:[[0,330,100,.018],[180,330,100,.018]],upgrade:[[0,523,160,.085,'sine',1047]],
  scroll:[[0,1050,125,.06,'dust'],[120,310,75,.06,'triangle']]
}
// Four bars in D major. The first 90 ms leave room for the wood click.
// One melodic voice on phones, with a quiet bass line on larger screens.
const overture: Note[] = [
  [90,587.33,570,.021], [715,440,285,.018], [1028,493.88,280,.019], [1340,739.99,590,.020],
  [1965,659.26,580,.021], [2590,587.33,285,.019], [2903,493.88,280,.018], [3215,440,570,.020],
  [3840,392,580,.022], [4465,493.88,280,.019], [4778,587.33,280,.020], [5090,659.26,590,.020],
  [5715,554.37,570,.019], [6340,587.33,1550,.023],
]
const bass: Note[] = [
  [90,293.66,1800,.0065,'triangle'], [1965,246.94,1800,.0065,'triangle'],
  [3840,196,1800,.0065,'triangle'], [5715,220,600,.006,'triangle'], [6340,293.66,1540,.006,'triangle'],
]
// Schedule by onset so a sustained bass note reserves one voice before
// the shorter melody notes that share its time span.
const desktopOverture = [...overture,...bass].sort(([a],[b]) => a-b)
export function score(event:Cue,variant?:Word|number,mobile=false):Note[]{
  if(event==='enter' && variant===undefined)return mobile ? overture : desktopOverture
  if(event==='release' && typeof variant==='string')return tones[variant]??[]
  if(event==='enter'||event==='region'){
    if(variant===3)return []
    const hz=[294,220,330][Number(variant)||0]
    return [[0,hz*2, event==='enter'?3600:2200,.016,'dust'],[320,hz,900,.014,'sine']]
  }
  if(event==='star')return [[0,[523,659,784][Number(variant)||0],90,.075]]
  return events[event]??[]
}

export function mixer(ctx:BaseAudioContext){
  const noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.28),ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  const limit=ctx.createWaveShaper()
  limit.curve=Float32Array.from({length:2049},(_,i)=>Math.max(-.19,Math.min(.19,(i-1024)/1024)))
  const master=ctx.createGain()
  master.connect(limit).connect(ctx.destination)
  const voices=new Set<{source:AudioScheduledSourceNode;gain:GainNode;group:Group;end:number;start:number}>()
  function stop(group?:Group){
    const t=ctx.currentTime
    for(const v of voices)if(!group||group===v.group){
      v.gain.gain.cancelScheduledValues(t)
      v.gain.gain.setTargetAtTime(0,t,.002)
      v.source.stop(t+.012)
      voices.delete(v)
    }
  }
  function setVolume(volume:number){
    if(!volume)return stop()
    // Update notes already scheduled by the opening phrase without replaying it.
    if(voices.size)master.gain.setTargetAtTime(volume/100,ctx.currentTime,.01)
    else master.gain.setValueAtTime(volume/100,ctx.currentTime)
  }
  function play(group:Group,notes:Note[],volume:number,at=ctx.currentTime,attack=.006){
    if(!volume)return
    setVolume(volume)
    for(const [offset,hz,duration,level,wave='sine',to] of notes){
      const start=at+offset/1000, end=start+duration/1000
      if([...voices].filter(v=>v.end>start&&v.start<end).length>=4)continue
      const gain=ctx.createGain()
      let source:AudioScheduledSourceNode
      if(wave==='dust'){
        const hiss=ctx.createBufferSource()
        hiss.buffer=noise
        hiss.loop=true
        const filter=ctx.createBiquadFilter()
        filter.type=hz>1000?'bandpass':'lowpass'
        filter.frequency.value=hz
        hiss.connect(filter).connect(gain)
        source=hiss
      }else{
        const tone=ctx.createOscillator()
        tone.type=wave
        tone.frequency.setValueAtTime(hz,start)
        if(to)tone.frequency.exponentialRampToValueAtTime(to,end)
        tone.connect(gain)
        source=tone
      }
      gain.connect(master)
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(level,start+attack)
      gain.gain.linearRampToValueAtTime(level*.58,start+duration/2500)
      gain.gain.linearRampToValueAtTime(0,end)
      const entry={source,gain,group,start,end}
      voices.add(entry)
      source.onended=()=>{voices.delete(entry);gain.disconnect();source.disconnect()}
      source.start(start)
      source.stop(end)
    }
  }
  // Only the last audible bed can fade into the next region. Drop pending bells
  // and older tails before scheduling a replacement, even on rapid navigation.
  function ambience(event:'enter'|'region',variant:Word|number|undefined,volume:number,mobile:boolean){
    const now=ctx.currentTime
    const fade = mobile ? .3 : .6
    const crossing=event==='region'
    const current=[...voices].filter(v=>v.group==='ambient')
    // Enabling sound, opening the book and skipping to the map share one phrase.
    if(!crossing && current.some(v=>v.end>now))return
    const notes=score(event,variant,mobile)
    if(!crossing && variant===undefined){
      play('ambient',notes,volume,now,.045)
      return
    }
    const previous=crossing && current.filter(v=>v.start<=now && v.end>now).at(-1)
    for(const v of current){
      if(v!==previous){
        v.source.stop(now)
        voices.delete(v)
        continue
      }
      v.end=Math.min(v.end,now+fade)
      const gain=v.gain.gain
      if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now)
      else {
        const value=gain.value
        gain.cancelScheduledValues(now)
        gain.setValueAtTime(value,now)
      }
      gain.linearRampToValueAtTime(0,v.end)
      v.source.stop(v.end)
    }
    const start=now+(crossing&&mobile?fade:0)
    play('ambient',crossing||mobile?notes.slice(0,1):notes,volume,start,crossing?fade:.25)
  }
  return {stop,play,ambience,setVolume}
}
let engine:ReturnType<typeof mixer>|undefined
let audio:AudioContext|undefined
export function adjustVolume(volume:number){engine?.setVolume(volume)}
export function silence(group?:Group){engine?.stop(group)}
export function closeAudio(){
  silence()
  const old=audio
  audio=undefined
  engine=undefined
  if(old)window.setTimeout(()=>void old.close().catch(()=>{}),16)
}
// Call synchronously inside a user gesture. Mounting a route must never
// create a context. After a suspension, resume without replaying old cues.
export function activateAudio(failed:()=>void){
  if(document.hidden || audio?.state==='running')return false
  try{
    const fresh=!audio || audio.state==='closed'
    if(!audio || audio.state==='closed'){
      const context=new AudioContext()
      audio=context
      engine=mixer(context)
    }
    const current=audio
    if(current.state!=='running')void current.resume().catch(()=>{
      if(audio!==current)return
      closeAudio()
      failed()
    })
    return fresh
  }catch{
    closeAudio()
    failed()
    return false
  }
}
export function play(prefs:Prefs,event:Cue,variant:Word|number|undefined,failed:()=>void){
  const group=audioEvents[event]
  if(!engine||!group||!prefs.sound||!prefs[group]||!prefs.volume||document.hidden)return
  try{
    if(event==='enter'||event==='region'){
      engine.ambience(event,variant,prefs.volume,matchMedia('(max-width: 900px), (max-height: 520px)').matches)
    }else engine.play(group,score(event,variant),prefs.volume)
  }catch{failed()}
}
