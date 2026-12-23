import {useEffect,useMemo,useState} from 'react'
import {displayBills} from '../shared/billing'
import {emptyFilter} from '../shared/history'
import type {Command,PriorEntries,View} from '../shared/types'
import {yearName} from '../shared/yearOpening'
import {HistoryDesk} from './history'
import {FollowUp} from './settlement'

// Last year's sales are loaded only while this screen is open.
export function PriorReturns({v,busy,send}:{v:View,busy:boolean,send:(cmd:Command,data?:unknown)=>Promise<boolean>}){
 const [data,load]=useState<PriorEntries|null>(),[failed,fail]=useState(false),[chosen,pick]=useState(''),[filter,remember]=useState(emptyFilter)
 useEffect(()=>{
  let current=true
  window.priorEntries!().then(x=>{if(current){load(x);fail(false)}}).catch(()=>{if(current)fail(true)})
  return ()=>{current=false}
 },[v])
 const earlier=useMemo(()=>{
  if(!data)return
  const view:View={...v,late:undefined,later:undefined,originals:[],profile:{...v.profile!,active:data.year,billing:data.billing||{}},
   sales:data.sales.map(s=>({...s})),settlements:data.settlements.map(e=>({...e,input:{...e.input}}))}
  displayBills(view)
  return view
 },[data,v])
 if(failed)return <p role="alert">Previous year sales could not be loaded. Go back and try again.</p>
 if(!earlier)return <p role="status">Loading previous year sales…</p>
 const sale=earlier.sales!.find(s=>s.draft.request===chosen)
 if(sale)return <><button className="secondary" onClick={()=>pick('')}>Back to FY {yearName(data!.year)} sales</button><FollowUp key={sale.number} s={sale} v={earlier} late={data!.year+1} busy={busy} send={send}>{null}</FollowUp></>
 return <HistoryDesk v={earlier} open={pick} returns saved={filter} remember={remember}/>
}
