import {showTime} from '../shared/dates'
import {useLayoutEffect,useRef,useState} from 'react'

declare global {
 interface Window {entryDraft?:(scope:string,request:string,data?:string)=>string|null}
}
type Saved<T>={request:string,time:string,held?:boolean,values:T}
export function useEntryDraft<T>(scope:string,request:string,values:T,restore:(v:T)=>boolean,paused=false,hold?:{fresh:()=>void,label:(s:T)=>string,busy:boolean}){
 const api=window.entryDraft
 const [list,setList]=useState<Saved<T>[]>([])
 const [expanded,expand]=useState(false)
 const [active,activate]=useState(false)
 const [deleting,ask]=useState('')
 const others=list.filter(s=>s.request!==request)
 const offer=!active&&list.find(s=>!s.held)

 const [status,setStatus]=useState('')
 const last=useRef({scope:'',request:'',json:''})
 const json=JSON.stringify(values)
 function load(){
  ask('');expand(false);setList([]);setStatus('')
  try{
   const raw=api?.(scope,'list')
   if(raw===null)throw Error()
   if(raw)setList(JSON.parse(raw))
  }catch{setStatus('Draft recovery unavailable')}
 }
 useLayoutEffect(()=>{
  if(!api||paused)return
  const prev=last.current
  last.current={scope,request,json}
  if(scope!==prev.scope||request!==prev.request){activate(false);load();return}
  if(json===prev.json)return
  const time=showTime(new Date())
  const result=api(scope,request,JSON.stringify({time,request,values}))
  setStatus(result===null?'Draft could not be saved':'Draft saved')
  activate(true);expand(false)
 },[scope,request,json,paused])
 function resume(s:Saved<T>){
  if(!restore(s.values)){setStatus('Customer, supplier or stock has changed. Check the records before resuming.');return}
  last.current={scope,request:s.request,json:JSON.stringify(s.values)}
  activate(true);expand(false);ask('');setStatus('Draft restored')
 }
 function discard(id:string){
  if(api?.(scope,id,'')===null){setStatus('Could not discard draft');return false}
  return true
 }
 function park(){
  if(!api||!hold||!active)return
  const time=showTime(new Date())
  if(api(scope,request,JSON.stringify({request,time,values,held:true}))===null){
   setStatus('Could not hold bill. Your entry is still open.');return
  }
  hold.fresh()
 }
 function controls(s:Saved<T>,quick=false){
  return <>
   <button type="button" disabled={hold?.busy||active} onClick={()=>resume(s)}>{quick?'Resume draft':'Resume'}</button>
   {deleting===s.request?<><button type="button" onClick={()=>{if(discard(s.request)){setList(list.filter(x=>x.request!==s.request));ask('')}}}>Confirm discard</button>
    <button type="button" className="secondary" onClick={()=>ask('')}>Keep draft</button></>:
    <button type="button" disabled={hold?.busy} className="secondary" onClick={()=>ask(s.request)}>{quick?'Discard draft':'Discard'}</button>}
  </>
 }
 const banner=api&&(hold||offer||status)?<div>
  <div className="actions">
   {hold&&<>
    <button type="button" className="secondary" disabled={!active||hold.busy||paused} onClick={park}>Hold bill</button>
    <button type="button" className="secondary" aria-expanded={expanded} onClick={()=>{expand(!expanded);ask('')}}>Held bills ({others.length})</button>
   </>}
   {offer&&!expanded&&<>Unfinished draft · {offer.time}{controls(offer,true)}</>}
   <span role="status">{status}</span>
  </div>
  {expanded&&hold&&<article style={{maxHeight:300,overflow:'auto'}}>
   <h3>Held bills and unfinished drafts</h3>
   {!others.length?'No other bills saved here.':active?'Hold the current bill before resuming another.':null}
   {others.map(s=><div key={s.request} className="actions" style={{paddingBlock:6,borderBottom:'1px solid #dde4ed'}}>
    <strong style={{flex:1}}>{hold.label(s.values)}</strong>
    <small>{s.held?'Held':'Draft'} · {s.time} · {s.request.slice(0,6)}</small>
    {controls(s)}
   </div>)}
  </article>}
 </div>:null
 return {banner,clear:()=>discard(request)}
}
