import {createContext,useEffect,useState} from 'react'
import type {Preferences,Profile} from '../shared/types'

// Settings that documents and prints need, wherever they are opened from.
export type InvoiceChoices=NonNullable<Preferences['invoice']>
export const plainInvoice:InvoiceChoices={logo:'',id:'',paper:'Half',telugu:false,bank:false}
export const Office=createContext<{official:boolean,invoice:InvoiceChoices,printer?:string,contacts?:string[],details?:Profile['legacyProfile']}>({official:false,invoice:plainInvoice})
// The owner's choice to look at every bill on screen before it prints.
export const previewFirst=':preview'
// Paper printers on this PC. With only one, it is used without asking.
export function usePrinters(saved=''){
 const [names,list]=useState<string[]>()
 useEffect(()=>{
  let active=true
  Promise.resolve(window.printers?.()).then(x=>{if(active)list(x||[])},()=>{if(active)list([])})
  return ()=>{active=false}
 },[])
 const found=names||[],target=saved===previewFirst?'':found.includes(saved)?saved:!saved&&found.length===1?found[0]:''
 return {names:found,target,choose:!!names&&!target&&saved!==previewFirst&&found.length>0}
}
// Sends the bill on screen to the printer without a Windows dialog.
export async function sendBill(printer:string){
 const sheet=document.querySelector<HTMLElement>('.saleCopy')!
 await document.fonts?.ready
 await Promise.all([...sheet.querySelectorAll('img')].map(x=>x.decode?.().catch(()=>{})))
 const roll=sheet.matches('.thermal'),tall=Math.max(...[...sheet.querySelectorAll<HTMLElement>('.billBody')].map(x=>x.offsetHeight))
 await window.printBill!({printer,paper:roll?'80':sheet.matches('.halfSheet')?'A5':'A4',...(roll?{height:receiptLength(tall)}:{})})
}
// A receipt page is as long as its bill, in millimetres.
export const receiptLength=(pixels:number)=>Math.max(100,Math.ceil(pixels/96*25.4)+24)
