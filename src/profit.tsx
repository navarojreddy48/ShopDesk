import {savedCost} from '../shared/reports'
import {useState} from 'react'
import {rupees,type BasketLine} from '../shared/sales'

const key='shopdesk.sales.showProfit'
export function useProfitVisibility(){
 const [visible,set]=useState(()=>{try{return window.localStorage.getItem(key)==='yes'}catch{return false}})
 function toggle(on:boolean){
  set(on)
  try{window.localStorage.setItem(key,on?'yes':'no')}catch{/* Still allow hiding in this window. */}
 }
 return {visible,toggle}
}

type Estimate={base:number,cost:number}
export function estimateProfit(line:BasketLine,base:number,buy:string){
 const value=savedCost(buy,line.gst,Math.round(Number(line.quantity)*1000))
 if(value===undefined)return
 return {base,cost:Number(value)}
}
export function combineProfit(lines:(Estimate|undefined)[]){
 const sum={base:0,cost:0}
 for(const line of lines){
  if(!line)return
  sum.base+=line.base
  sum.cost+=line.cost
 }
 return sum
}
export function Profit({value,summary=false}:{value?:Estimate,summary?:boolean}){
 if(!value)return <small className="profitFigure missingCost">{summary?'Bill estimate unavailable · missing purchase rate':'Missing purchase rate'}</small>
 const profit=value.base-value.cost
 const margin=value.base?(profit*100/value.base).toFixed(2)+'%':'—'
 return <small className={'profitFigure'+(profit<0?' negativeProfit':'')}>
  {summary&&<>Estimated cost {rupees(value.cost)} · </>}{profit<0?'Loss':'Profit'} {rupees(Math.abs(profit))} · Margin {margin}
 </small>
}
