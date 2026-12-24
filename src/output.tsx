import {PrintPreview} from './printPreview'
import {useState,useEffect,useRef,useContext} from 'react'
import {Office,sendBill,usePrinters} from './office'
import {Printer,FileSpreadsheet,FileDown} from 'lucide-react'
export function Output({title,invoice=false,autoPrint=false,paper,onPaper,half,slip}:{half?:boolean,slip?:boolean,paper?:string,onPaper?:(value:string)=>void,title:string,invoice?:boolean,autoPrint?:boolean}){
 const tools=useRef<HTMLDivElement>(null),office=useContext(Office),{target}=usePrinters(office.printer),direct=invoice||slip?target:'',go=useRef(()=>{})
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(e.ctrlKey&&e.key.toLowerCase()==='p'&&!document.querySelector('dialog[open]')){
    e.preventDefault();if(!e.repeat)go.current()
   }
  }
  if(tools.current===document.querySelector('.saleCopy div.outputTools'))window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[])
 const [preview,show]=useState(autoPrint)
 const [busy,wait]=useState(false),[message,status]=useState('')
 go.current=()=>{
  if(!direct){show(true);return}
  if(busy)return
  wait(true);status('Printing…')
  sendBill(direct).then(()=>status('Sent to '+direct+'.'),()=>status('Could not print. Check the printer, then choose Print again or Preview.')).finally(()=>wait(false))
 }
 async function save(format:'pdf'|'xlsx'){
  const root=document.querySelector<HTMLElement>('.saleCopy')!
  const rows:string[][]=[['ShopDesk'],[title]]
  if(format==='xlsx'){
   for(const el of root.querySelectorAll<HTMLElement>('h2,h3,p,tr,.invoiceTotals>div,.counts>section,.identity,.customNote')){
    if(el.closest('.outputTools,.nextCopy,.reportHeading'))continue
    if(el.matches('tr')){
     const cells=Array.from(el.children).filter(x=>!x.classList.contains("outputTools")).map(x=>(x as HTMLElement).innerText)
     if(el.querySelector('th'))cells.unshift('#header')
     rows.push(cells)
    }
    else if(el.matches('.invoiceTotals>div'))rows.push(Array.from(el.children).filter(x=>!x.classList.contains("outputTools")).map(x=>(x as HTMLElement).innerText))
    else if(el.matches('.counts>section'))rows.push([el.firstChild?.textContent||'',el.querySelector('b')?.innerText||''])
    else if(el.innerText.trim())rows.push([el.innerText])
   }
  }
  wait(true)
  try{status(await window.saveDocument({format,title,rows}))}catch{status('Could not save. Check the destination and try again.')}
  finally{wait(false)}
 }
 return <div ref={tools} className="outputTools">
 <div className="actions">
 {invoice&&<label>Paper<select name="paper" value={paper} onChange={e=>onPaper?onPaper(e.target.value):e.currentTarget.closest('.saleCopy')!.classList.toggle('thermal',e.target.value==='80')}>{half&&<option value="Half">Half A4</option>}<option>A4</option>{onPaper&&<option>A5</option>}<option value="80">80 mm receipt</option></select></label>}
 <button disabled={busy} onClick={()=>go.current()}><Printer size={16}/>Print</button>
 {direct&&<button className="secondary" disabled={busy} onClick={()=>show(true)}>Preview</button>}
 <button className="secondary" disabled={busy} onClick={()=>save('pdf')}><FileDown size={16}/>Save PDF</button>
 <button className="secondary" disabled={busy} onClick={()=>save('xlsx')}><FileSpreadsheet size={16}/>Save Excel</button>
 </div>{preview&&<PrintPreview title={title} close={()=>show(false)} save={()=>save('pdf')}/>}{message&&<p role="status">{message}</p>}</div>
}
// Paper names the shop, report and period. On screen the page and its tabs already do.
export function Heading({title,screen}:{title:string,screen?:string}){
 return <div className="reportHeading">{screen&&<h3 className="outputTools">{screen}</h3>}<div className="paperOnly"><h3>{title}</h3></div><Output title={title}/></div>
}
