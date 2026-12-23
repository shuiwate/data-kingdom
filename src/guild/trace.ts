import type {Compiled, Problem} from './compiler'
import {arcs, logic, spells, spellWord, type Word} from './world'

export type Span = {
  key: Word
  depth: number
  occurrence: number
  source: [number,number]
  sql: [number,number]
  owner: number
  version: number
}
type Token = {key:Word; start:number; end:number; depth:number}
const patterns = spells.map(s=>s[0].replace(' ',String.raw`\s+`)).join('|')
const lex = new RegExp(/'(?:''|[^'])*'|"(?:""|[^"])*"|\[[^\]]*\]|`[^`]*`|【([^】]+)】|[()]/.source +
  '|\\b(' + patterns + ')\\b', 'gi')

// Scan whole tokens in each representation. Quoted data never makes a clause.
function scan(text:string) {
  const tokens: Token[]=[]
  let depth=0
  for(const item of text.matchAll(lex)){
    const [part, name, keyword]=item
    if(part==='(') depth++
    if(part===')') depth=Math.max(0,depth-1)
    const key = name ? spellWord(name) : keyword?.replace(/\s+/g,' ').toUpperCase() as Word
    if(key) tokens.push({key, start:item.index, end:item.index+part.length,depth})
  }
  return tokens
}
function extent(text:string,tokens:Token[],index:number):[number,number] {
  const {start,end,depth}=tokens[index]
  let until=tokens[index+1]?.start ?? text.length
  if(tokens[index].key==='AS'){
    const alias=text.slice(end,until).match(/^\s*(?:"(?:""|[^"])*"|\[[^\]]+\]|[\p{L}_][\p{L}\p{N}_]*)/u)
    if(alias)until=end+alias[0].length
  }
  if(depth>0 && (tokens[index+1]?.depth ?? 0)<depth) {
    const tail=text.slice(end,until).replace(/'(?:''|[^'])*'|"(?:""|[^"])*"/g,m=>' '.repeat(m.length))
    let inner=0
    for(let j=0;j<tail.length;j++){
      if(tail[j]==='(') inner++
      if(tail[j]===')' && --inner<0) {until=end+j;break}
    }
  }
  return [start,start+text.slice(start,until).trimEnd().replace(/;$/,'').trimEnd().length]
}
export function trace(input:string,compiled:Compiled,version:number):Span[]{
  const a=scan(input), b=scan(compiled.sql)
  if(a.length!==b.length || a.some((t,i)=>t.key!==b[i].key||t.depth!==b[i].depth)) return []
  const occurrences=new Map<string,number>()
  const leaders = new Map<number,number>()
  return a.map(({key,depth},i)=>{
    const group=depth+'-'+key
    const occurrence=(occurrences.get(group)??0)+1
    occurrences.set(group,occurrence)
    if(!['AS','ON','DISTINCT'].includes(key)) leaders.set(depth,i)
    return {key, depth, occurrence, source:extent(input,a,i),sql:extent(compiled.sql,b,i),
      owner:leaders.get(depth)??i, version}
  })
}
export const selectionAt=(parts:Span[],pos:number)=>parts.reduce((found,p,i)=>p.source[0]<=pos?i:found,-1)
export function replaySteps(parts:Span[],primary:Word){
  const order:Word[]=primary==='SELECT'?['WITH',...logic]:[]
  return parts.map((p,i)=>({...p,index:i})).filter(p=>!p.depth && !['AS','ON'].includes(p.key))
    .sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key))
}
export type Slot={label:string;index:number;state:string;range?:[number,number]}
export function slots(input:string,parts:Span[],c:Compiled,valid:boolean,issue?:Problem,checks:boolean[]=[]):Slot[]{
  const op=c.primary
  if(op==='DROP')return ['Backup','Row count','Table name'].map((label,i)=>({label,index:0,state:checks[i]?'Verified':'Sealed'}))
  const keys:Word[]= op==='SELECT'?arcs : op==='DELETE'?['DELETE','FROM','WHERE'] :
    op==='UPDATE'?['UPDATE','SET','WHERE']:op==='CREATE'?['CREATE']:['INSERT','VALUES']
  const list:Slot[]=keys.map(key=>{
    const index=parts.findIndex(p=>!p.depth && p.key===key)
    const required=(key==='WHERE' && op!=='SELECT') || (key==='FROM' && issue?.code==='TABLE')
    const locked=key==='WHERE'&&issue?.code==='RANGE'
    return {label:key,index,state:locked?'Unsafe':index<0?(required?'Missing':'Optional'):valid?'Ready':issue?'Fix needed':'Checking'}
  })
  if(op==='CREATE'||op==='INSERT'){
    const root=parts[list[0].index]
    const start=root?.source[0]??0
    const end=root?.source[1]??0
    const open=input.slice(start,end).indexOf('(')
    if(open>=0) list[0].range=[start,start+open]
    list.splice(1,0,{label:op==='CREATE'?'Column definitions':'Columns',index:list[0].index,
      range:open>=0?[start+open,end]:undefined,state:open<0?(op==='CREATE'?'Missing':'Caution'):list[0].state})
  }
  return list
}
