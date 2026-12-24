import {useRecordScroll} from './scroll'
import {showDate} from '../shared/dates'
import {collectionPlan} from '../shared/collection'
import {useProfitVisibility,estimateProfit,combineProfit,Profit} from './profit'
import {belowCost,repeatSale,futureDate} from '../shared/entryChecks'
import {PreviousRate,previousRates} from './previousRates'
import {useEntryDraft} from './drafts'
import {PreviousBalance} from './previousBalance'
import {supplierAccount} from '../shared/payables'
import {EntryKeys} from './entryKeys'
import {remainingLayers,allocate,printedBatch,noBatch,batchLabel,plainStock} from '../shared/stockFlow'
import {batchDates} from './batchDates'
import {LocalCopy} from './localCopy'
import {billNumber} from '../shared/billing'
import {licenceFor,officialSaleIssue} from '../shared/official'
import {phoneKey} from '../shared/customer'
import {HistoryDesk} from './history'
import {PriorReturns} from './priorReturns'
import {yearName} from '../shared/yearOpening'
import {emptyFilter} from '../shared/history'
import {Copy,Totals,series} from './invoiceCopy'
import {states} from '../shared/states'
import {Office,usePrinters} from './office'
import {account} from '../shared/settlement'
import {FollowUp,balanceText} from './settlement'
import {useContext,useEffect,useMemo,useRef,useState} from 'react'
import {Trash2,Search,Save,Printer} from 'lucide-react'
import {localPlace,supplyIssue,calculate,rupees,seriesFor,type Draft,type Invoice} from '../shared/sales'
import type {View,Command} from '../shared/types'
type Props={initial?:string,returns?:boolean,v:View,busy:boolean,history:boolean,send:(c:Command,d?:unknown)=>Promise<boolean>}
const fmt=rupees
function blank(v:View):Draft{
 const period=v.profile!.active!,t=new Date()
 const today=[t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')
 const category=v.inventory!.products[0]?.category||'Fertilizer'
 return {period,date:today>=period+'-04-01'&&today<=(period+1)+'-03-31'?today:'',series:seriesFor(category)+'R',party:null,tax:'Local',inclusive:true,place:localPlace(v.profile!.gstin),round:true,discount:'0',cash:'0',upi:'0',card:'0',lines:[],allowShortage:true,request:crypto.randomUUID()}
}
export function SalesDesk(props:Props){
 const {v,history}=props
 const [earlier,seeEarlier]=useState(false)
 const [session,restart]=useState(0),[printing,print]=useState(false)
 const {target}=usePrinters(useContext(Office).printer),[quick,setQuick]=useState(''),[last,remember]=useState<{request:string,text:string}>()
 const [filters,changeFilters]=useState(emptyFilter),[chosen,pick]=useState('')
 // After a printed bill the next customer can be typed straight away.
 useEffect(()=>{if(last&&!chosen)document.querySelector<HTMLInputElement>('[name=customerPhone]')?.focus()},[last,chosen])
 useRecordScroll(!!chosen)
 if(!history&&v.originalError&&!v.profile?.billing)return <article>Legacy invoice numbers unavailable. Check the archive before posting a sale.</article>
 if(!v.profile!.active)return <article>Select a financial year under Business first.</article>
 if(!history&&v.preferences?.numbers?.confirm)return <article><h3>Confirm bill numbers first</h3><p>Older records were put back. Enter the last printed bill numbers in Safety & settings, under Business Management, so no number is issued twice.</p></article>
 const one=v.sales!.find(s=>s.draft.request===chosen)
 if(one&&quick)return <><p role="status">Printing {one.number}…</p><Copy v={v} key={one.number+quick} net={account(one,v.settlements!).net} s={one} status={account(one,v.settlements!).status} quick={{printer:quick,done:failed=>{
  setQuick('')
  if(failed){remember({request:chosen,text:one.number+' is saved, but it did not print. Check the printer, then choose Print.'});return}
  remember({request:chosen,text:one.number+' · '+one.customer+' · '+fmt(one.result.total)+' sent to '+quick+'.'});pick('');restart(x=>x+1)
 }}}/></>
 if(one)return <>{!history&&last?.request===chosen&&<p role="alert">{last.text}</p>}<button className="secondary" onClick={()=>pick('')}>{history?'Back to invoices':'New sale'}</button><FollowUp {...props} s={one}><Copy v={v} key={one.number} net={account(one,v.settlements!).net} autoPrint={printing} s={one} status={account(one,v.settlements!).status}/></FollowUp></>
 const crossing=props.returns&&!!v.yearPlan?.revision&&!!window.priorEntries
 if(history&&crossing)return <><div className="actions tabs outputTools" role="group" aria-label="Sales year">{[false,true].map(x=><button key={String(x)} aria-pressed={x===earlier} className={x===earlier?'':'secondary'} onClick={()=>seeEarlier(x)}>Sales in FY {yearName(v.profile!.active!-(x?1:0))}</button>)}</div>
 {earlier?<PriorReturns v={v} busy={props.busy} send={props.send}/>:<HistoryDesk v={v} open={pick} returns saved={filters} remember={changeFilters}/>}</>
 if(history)return <HistoryDesk v={v} open={pick} returns={props.returns} saved={filters} remember={changeFilters}/>
 return <>{last&&<div className="lastBill" role="status"><span>{last.text}</span><button className="secondary" onClick={()=>{const id=last.request;remember(undefined);print(false);pick(id)}}>Open bill</button></div>}
 <Register key={session} {...props} fresh={()=>{remember(undefined);restart(x=>x+1)}} posted={(id,p)=>{remember(undefined);print(!!p&&!target);setQuick(p?target:'');pick(id)}}/></>
}
function Register({initial,v,busy,send,posted,editing,fresh}:Props&{fresh?:()=>void,editing?:Invoice,posted:(id:string,print?:boolean)=>void}){
 const [d,set]=useState(()=>{if(editing)return editing.draft;const d=blank(v);return {...d,series:initial||d.series}}),[q,search]=useState(''),[review,confirm]=useState(false),[error,warn]=useState('')
 const input=useRef<HTMLInputElement>(null)
 const gstin=v.profile?.gstin||''
 const taxIssue=supplyIssue(gstin,d.tax,d.place)
 const taxBox=useRef<HTMLDivElement>(null)
 const [collection,collect]=useState<{amount:string,method:string}>()
 const update=(a:Partial<Draft>)=>{if('party' in a&&a.party!==d.party)collect(undefined);set({...d,...a});warn('')}
 const line=(i:number,patch:Partial<Draft['lines'][number]>)=>update({lines:d.lines.map((l,j)=>i===j?{...l,...patch}:l)})
 const stock=v.inventory!,balances=new Map<number,number>()
 for(const m of stock.moves)balances.set(m.lot,(balances.get(m.lot)||0)+(m.kind==='Decrease'?-m.quantity:m.quantity))
 if(editing)for(const l of editing.draft.lines)balances.set(l.lot,(balances.get(l.lot)||0)+Math.round(Number(l.quantity)*1000))
 const lots=stock.lots.map(b=>({...b,p:stock.products.find(p=>p.id===b.product)!,qty:(balances.get(b.id)||0)/1000}))
 const known=new Set(lots.filter(plainStock).map(l=>l.product))
 if(d.allowShortage)for(const p of stock.products)if(!known.has(p.id))lots.push({p,id:-p.id,product:p.id,number:noBatch,made:'',expiry:'',qty:0})
 const itemStock=new Map<number,number>()
 for(const b of lots)itemStock.set(b.product,(itemStock.get(b.product)||0)+Math.round(b.qty*1000))
 const layers=remainingLayers(stock.moves,new Set(editing?.details.map(x=>x.movement)))
 const order=new Map<number,number>()
 layers.forEach((l,i)=>{if(!order.has(l.lot))order.set(l.lot,i)})
 const official=useContext(Office).official
 const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
 // Expired goods cannot be sold today, even on a bill dated earlier. A batch already on the bill being edited stays.
 const expired=(b:typeof lots[number])=>!!b.expiry&&b.expiry<today&&!editing?.draft.lines.some(l=>l.lot===b.id)
 const dated=(b:typeof lots[number])=>!expired(b)&&(!d.date||(!b.made||b.made<=d.date)&&(!b.expiry||b.expiry>=d.date))&&!/^\[(UNALLOCATED|CHECK)\]/.test(b.number)&&seriesFor(b.p.category)===d.series[0]&&!d.lines.some(l=>l.lot===b.id)
 const usable=(b:typeof lots[number])=>dated(b)&&b.qty>0&&(itemStock.get(b.product)||0)>0
 const selectable=(b:typeof lots[number])=>usable(b)||!!d.allowShortage&&dated(b)
 const [product,pickProduct]=useState(0)
 const [codes,setCodes]=useState<Record<number,string>>(()=>Object.fromEntries(editing?.draft.lines.map((l,i)=>[lots.find(b=>b.id===l.lot)!.product,editing.details[i].hsn])||[]))
 const missing=stock.products.filter(p=>!p.hsn&&d.lines.some(l=>lots.find(b=>b.id===l.lot)?.product===p.id))
 const groups=new Map<number,typeof lots>()
 for(const b of lots){
  if(b.number==='[UNALLOCATED]')continue
  if(!groups.has(b.product))groups.set(b.product,[])
  groups.get(b.product)!.push(b)
 }
 for(const group of groups.values())group.sort((a,b)=>Number(usable(b))-Number(usable(a))||(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity))
 const needle=q.trim().toLowerCase()
 const available=stock.products.filter(p=>seriesFor(p.category)===d.series[0]).map(p=>{
  const group=groups.get(p.id)||[]
  return {id:p.id,product:p.id,p,group,count:group.filter(usable).length}
 }).filter(({p,group})=>[p.name,p.sku,p.barcode,...group.map(b=>b.number)].some(x=>x.toLowerCase().includes(needle)))
 .sort((a,b)=>Number(!!b.count)-Number(!!a.count))
 const batches=groups.get(product)||[]
 const [manual,setManual]=useState(false)
 const eligibleLots=batches.filter(usable)
 const availableUnits=Math.min(eligibleLots.reduce((sum,b)=>sum+Math.round(b.qty*1000),0),(itemStock.get(product)||0)-d.lines.reduce((sum,l)=>sum+(batches.some(b=>b.id===l.lot)?Math.round(+l.quantity*1000):0),0))
 const fallback=batches.find(b=>selectable(b)&&plainStock(b))??batches.find(selectable)
 const defaults=(id:number)=>v.masters!.details.find(x=>x.kind==='product'&&x.id===id)?.data
 const [pending,stage]=useState<Draft['lines'][number]>(),[searching,showMatches]=useState(false),[cursor,highlight]=useState(-1)
 const keys=['cash','upi','card','credit'] as const
 type Tender=typeof keys[number]
 const [enabled,enable]=useState<Record<Tender,boolean>>({cash:!editing||!!editing.result.cash,upi:!!editing?.result.upi,card:!!editing?.result.card,credit:!!editing?.result.due})
 const [credit,setCredit]=useState(((editing?.result.due||0)/100).toFixed(2))
 const [balance,balanceWith]=useState<Tender|undefined>(()=>keys.find(k=>enabled[k]))

 const preview=(id:number)=>{
  const b=lots.find(b=>b.id===id)!
  return {lot:id,quantity:String(b.qty>0?Math.min(1,b.qty):1),rate:d.series.endsWith('W')&&defaults(b.p.id)?.wholesale||String(b.p.sell/1000),gst:defaults(b.p.id)?.gst||'',discount:'0'}
 }
 const [itemsOpen,openItems]=useState(false),[itemIndex,setItemIndex]=useState(-1)
 const closeItems=()=>{openItems(false);setItemIndex(-1)}
 const picked=stock.products.find(p=>p.id===product)
 function selectItem(b:typeof available[number]){
  const choices=b.group.filter(usable)
  const first=choices[0]||b.group.find(x=>selectable(x)&&plainStock(x))||b.group.find(selectable)
  setManual(false);pickProduct(b.product);stage(first?preview(first.id):undefined)
  search('');closeItems();warn('')
  queueMicrotask(()=>input.current?.form?.querySelector<HTMLElement>(first?'[name=addquantity]':'[name=saleBatch]')?.focus())
 }
 const add=(id:number)=>{
  if(!pending)return
  const units=Math.round(+pending.quantity*1000)
  if(!Number.isSafeInteger(units)||units<=0||Math.abs(+pending.quantity*1000-units)>0.000001)return warn('Enter a positive quantity with up to three decimal places.')
  const allowed=new Set(eligibleLots.filter(b=>!manual||b.id===id).map(b=>b.id))
  const covered=Math.max(0,Math.min(units,availableUnits,manual?Math.round((batches.find(b=>b.id===id)?.qty||0)*1000):units))
  const parts=covered?allocate(layers,allowed,covered):new Map<number,number>()
  if(!parts)return warn('Check the batch and sale date.')
  if(covered<units){
   const target=manual?batches.find(b=>b.id===id):fallback
   if(!d.allowShortage||!target||!selectable(target))return warn('Insufficient stock. Tick Allow negative stock or reduce quantity.')
   parts.set(target.id,(parts.get(target.id)||0)+units-covered)
  }
  update({lines:[...d.lines,...Array.from(parts,([lot,n])=>({...pending,lot,quantity:String(n/1000)}))]})
  stage(undefined);pickProduct(0)
  search('');closeItems();queueMicrotask(()=>input.current?.focus())
 }
 const buyer=v.book!.people.find(p=>p.id===editing?.draft.party)
 const [phone,setPhone]=useState(buyer?.phone||''),[personName,setName]=useState(buyer?.name||''),[village,setVillage]=useState(buyer?.village||'')
 const [revealed,reveal]=useState<{party:number,value:string}>()
 const customers=v.book!.people.filter(p=>p.kind!=='Supplier')
 const selected=customers.find(p=>p.id===d.party)
 const rates=useMemo(()=>previousRates(v,'sale',d.party,d.date,editing?.draft.request),[v,d.party,d.date,editing])
 const previousBalance=useMemo(()=>selected?supplierAccount(v,selected.id,editing?.number).due:undefined,[v,selected?.id,editing?.number])
 const outstanding=!editing&&previousBalance!==undefined&&previousBalance<0n
 const received=collection&&/^\d{1,10}(\.\d{1,2})?$/.test(collection.amount)?Math.round(Number(collection.amount)*100):0
 const plan=useMemo(()=>outstanding&&d.party?collectionPlan(v,d.party,d.date,received):{limit:0,parts:[]},[v,d.party,d.date,received,outstanding])
 const invalidCollection=!!collection&&(!received||received>plan.limit)
 const normalized=phoneKey(phone)
 const byPhone=normalized?v.book!.people.filter(p=>phoneKey(p.phone)===normalized):[]
 const eligible=byPhone.filter(p=>p.kind!=='Supplier')
 const creating=!selected&&!byPhone.length&&(!!normalized||(!phone.trim()&&!!personName.trim()))
 const tail=v.masters?.details.find(m=>m.kind==='party'&&m.id===d.party)?.data.aadhaarTail
 const locked=!!d.party&&v.protectedIds?.includes(d.party)
 const shown=locked&&revealed?.party===d.party?revealed.value:''
 const query=personName.trim().toLowerCase()
 const searchingName=searching&&!selected&&!review&&!!query
 const matches=query&&!selected?customers.filter(p=>[p.name,p.code,p.village].some(x=>x.toLowerCase().includes(query))):[]
 const closeMatches=()=>{showMatches(false);highlight(-1)}
 const resetPerson=()=>{setSeparate('');setName('');setVillage('');reveal(undefined);closeMatches()}
 function choose(id:number){
  resetPerson()
  setVillage(customers.find(x=>x.id===id)?.village||'')
  setPhone(customers.find(x=>x.id===id)?.phone||'')
  update({party:id||null})
 }
 function lookup(raw:string){
  closeMatches()
  const key=phoneKey(raw)
  const found=key?customers.filter(x=>phoneKey(x.phone)===key):[]
  if(selected||found.length||normalized&&key!==normalized)resetPerson()
  if(found.length===1)setVillage(found[0].village)
  setPhone(raw)
  update({party:found.length===1?found[0].id:null})
 }
 const needsCustomer=!selected&&!!(phone.trim()||personName.trim()||village.trim())
 const [separate,setSeparate]=useState('')
 const ambiguous=creating&&!normalized&&matches.length>0&&separate!==query
 const issue=ambiguous?'Select a matching customer or choose Create separate customer.':needsCustomer&&!creating?(!normalized?(phone.trim()?'Enter a 10-digit mobile number or leave it blank.':'Enter the customer name or clear the customer fields.'):eligible.length?'Choose the customer who shares this phone.':'This number belongs to a supplier. Update its account type in Suppliers first.'):
  creating&&!personName.trim()?'Enter the new customer’s name.':''
 const formal=official&&!editing&&d.lines.length?officialSaleIssue({series:d.series,licence:licenceFor(d.series,v.profile?.legacyProfile),rates:d.lines.map(l=>l.gst),
  buyer:selected?{name:selected.name,place:[selected.address,village,selected.mandal].join(' '),gstin:selected.gstin}:creating?{name:personName,place:village,gstin:''}:undefined}):''
 const sequence=1+Math.max(v.preferences?.numbers?.last[d.series]||0,v.sales!.reduce((n,s)=>s.draft.series===d.series?Math.max(n,s.seq):n,0))
 let r:Invoice['result']|undefined,problem=''
 const amounts={cash:d.cash,upi:d.upi,card:d.card,credit}
 const selectedMethods=keys.filter(k=>enabled[k])
 const cents=(x:string)=>Math.round(Number(x)*100)
 if(d.lines.length)try{
  const total=calculate({...d,cash:'0',upi:'0',card:'0'}).total
  if(balance){
   const used=selectedMethods.reduce((n,k)=>n+(balance===k?0:cents(amounts[k])),0)
   amounts[balance]=(Math.max(0,total-used)/100).toFixed(2)
  }
  r=calculate({...d,cash:amounts.cash||'0',upi:amounts.upi||'0',card:amounts.card||'0'})
 }catch(e){problem=(e as Error).message}
 function applyAmounts(values:typeof amounts){
  setCredit(values.credit)
  update({cash:values.cash,upi:values.upi,card:values.card})
 }
 function toggle(k:Tender){
  const next={...enabled,[k]:!enabled[k]}
  enable(next)
  balanceWith(keys.find(x=>next[x]&&x!==k)??keys.find(x=>next[x]))
  applyAmounts({...amounts,[k]:'0'})
  if(next[k])requestAnimationFrame(()=>{const el=formRef.current?.querySelector<HTMLInputElement>('[name='+k+']');el?.focus();el?.select()})
 }
 function enter(k:Tender,value:string){
  balanceWith(selectedMethods.find(x=>x!==k))
  applyAmounts({...amounts,[k]:value})
 }
 let estimate:Invoice['result']|undefined
 if(pending)try{estimate=calculate({...d,lines:[pending],discount:'0',hamali:'0',freight:'0',otherCharges:'0',round:false})}catch{}
 const staged=batches.find(b=>b.id===pending?.lot)
 const money=(label:string,k:'discount'|'hamali'|'freight'|'otherCharges')=><label>{label}<input name={k} type="number" step="0.01" min="0" required value={d[k]??'0'} onFocus={e=>e.target.select()} onChange={e=>{update({[k]:e.target.value})}}/></label>
 const printNow=useRef(false)
 const formRef=useRef<HTMLFormElement>(null)
 const visibility=useProfitVisibility()
 const showProfit=visibility.visible&&!review
 const exactBuy=useMemo(()=>new Map(v.masters?.details.filter(m=>m.kind==='product'&&m.exactBuy).map(m=>[m.id,m.exactBuy])),[v.masters])
 const costRate=(p:{id:number,buy:number})=>exactBuy.get(p.id)??String(p.buy/1000)
 const estimates=r?r.lines.map((x,i)=>{
  const l=d.lines[i],p=lots.find(b=>b.id===l.lot)?.p
  const index=editing?.draft.lines.findIndex(line=>line.lot===l.lot)??-1
  return p?estimateProfit(l,x.base,index>=0?editing!.details[index].costRate||'':costRate(p)):undefined
 }):[]
 const losses=estimates.flatMap((x,i)=>x&&x.cost>x.base?[lots.find(b=>b.id===d.lines[i].lot)?.p.name||'Line '+(i+1)]:[])
 const duplicate=r&&d.lines.length&&!creating?repeatSale(v,d,r.total):undefined
 const cautions=!!losses.length||futureDate(d.date)||!!duplicate
 const [toPrint,setPrint]=useState(false),printers=usePrinters(useContext(Office).printer),[choosing,askPrinter]=useState(false),[awaiting,printAfter]=useState(false)
 // Choosing the printer carries on with the bill that was waiting for it.
 useEffect(()=>{if(awaiting&&!busy&&printers.target){printAfter(false);printBillNow()}},[awaiting,busy,printers.target])
 const nextNo=editing?.number??billNumber(v.profile!.billing||{},d.series,sequence)
 const retail=!editing&&d.series.endsWith('R')
 const [lookupNo,typeNo]=useState<string>(),[opened,openBill]=useState(''),[lookupError,reportLookup]=useState('')
 const resetNo=()=>{typeNo(undefined);reportLookup('');openBill('')}
 const findBill=()=>{
  const value=lookupNo?.trim().toUpperCase().replace(/^SV\//,'')
  if(!value||value===nextNo){resetNo();return}
  const prefix=d.series+'/'
  const ref=/^[0-9]+$/.test(value)?prefix+value:value
  const matches=[
   ...v.sales!.filter(s=>s.draft.series===d.series&&s.draft.period===d.period&&(s.number===ref||s.internalNumber===value)).map(s=>s.draft.request),
   ...(v.originals||[]).filter(o=>o.type==='SV'&&ref.startsWith(prefix)&&o.ref===ref&&o.date>=d.period+'-04-01'&&o.date<=(d.period+1)+'-03-31').map(o=>o.id)
  ]
  if(matches.length!==1)return reportLookup(matches.length?'Multiple bills match. Use View Sales.':'No matching bill in this series and financial year.')
  reveal(undefined);openBill(matches[0]);window.scrollTo(0,0)
 }
 const draft=useEntryDraft(d.period+'/sale/'+(initial||'pos')+(editing?'/'+d.request+'/'+(editing.versions?.length||0):''),d.request,
  {d,collection,q,product,codes,manual,pending,enabled,credit,balance,phone,personName,village,separate},s=>{
   if(s.d.party&&!customers.some(c=>c.id===s.d.party))return false
   if(s.product&&!stock.products.some(p=>p.id===s.product))return false
   if([...s.d.lines,s.pending].some(l=>l&&!lots.some(b=>b.id===l.lot)))return false
   collect(s.collection);set(s.d);search(s.q);pickProduct(s.product);setCodes(s.codes);setManual(s.manual);stage(s.pending)
   enable(s.enabled);setCredit(s.credit);balanceWith(s.balance);setPhone(s.phone);setName(s.personName)
   setVillage(s.village);setSeparate(s.separate);reveal(undefined);confirm(false);resetNo()
   warn('')
   return true
  },false,fresh?{fresh,busy,label:s=>[s.personName||s.phone||'Walk-in',s.d.series,showDate(s.d.date),
   s.d.lines.length+' lines',lots.find(b=>b.id===s.d.lines[0]?.lot)?.p.name||s.q].filter(Boolean).join(' · ')}:undefined)
 if(opened){
  const sale=v.sales!.find(s=>s.draft.request===opened)
  const original=v.originals?.find(o=>o.id===opened)
  return <><button className="secondary" onClick={resetNo}>Back to draft</button>
   {sale?sale.official||[...v.settlements!,...(v.later||[])].some(e=>e.input.invoice===sale.number)?<><p>{sale.official?'Official bills cannot be edited after they are saved. To correct one, open it from View Sales and cancel it or add a return, then make a new bill.':'Linked payments, returns or cancellations prevent editing this bill.'}</p><Copy v={v} key={sale.number} net={account(sale,v.settlements!).net} s={sale} status={account(sale,v.settlements!).status}/></>:
    <Register key={sale.draft.request} initial={sale.draft.series} v={v} busy={busy} send={send} posted={()=>resetNo()} history={false} editing={sale}/>:
    original?<LocalCopy original={original} v={v} busy={busy} send={send}/>:<p>Bill unavailable.</p>}</>
 }
 function step(delta:number){
  const prefix=d.series+'/'
  const refs=[...new Set([...v.sales!.map(s=>s.number),...(v.originals||[]).filter(o=>o.type==='SV').map(o=>o.ref)])].filter(n=>n.startsWith(prefix)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  const at=refs.indexOf(lookupNo||'')
  const next=refs[Math.max(0,(at<0?refs.length:at)+delta)]||nextNo
  typeNo(next);reportLookup(refs.length?'':'No previous bills in this series.')
  formRef.current?.querySelector<HTMLInputElement>('#invoiceNo')?.focus()
 }
 function printBillNow(){
  if(!formRef.current?.querySelector<HTMLButtonElement>('[data-submit]:enabled'))return
  printNow.current=true;formRef.current.requestSubmit();printNow.current=false
 }
 return <form ref={formRef} className="register entryWork sellWork" onSubmit={async e=>{
  e.preventDefault()
  if(retail&&lookupNo!==undefined&&lookupNo!==nextNo){findBill();return}
  if(taxIssue&&taxBox.current){
   taxBox.current.querySelector<HTMLInputElement>('[name=place]')?.focus()
   return
  }
  if(invalidCollection)return warn('Check the amount collected for previous bills.')
  if(issue)return warn(issue)
  if(product&&!pending)return warn('Choose a batch for the selected product.')
  if(q.trim()&&!pending)return warn("Select a matching item or clear the item search.")
  if(pending)return warn('Add the selected item or clear the item selection first.')
  if(!r||!d.lines.length)return warn(problem||'Add a stocked batch first.')
  if(formal)return warn(formal)
  if(!selectedMethods.length||r.due!==cents(amounts.credit))return warn('Payment amounts must equal the bill total. Tick Credit for a balance due later.')
  if(r.due<0||r.due&&!d.party&&!creating)return warn(r.due<0?'Payments exceed the bill.':'Select a customer for credit or pay in full.')
  if(printNow.current&&printers.choose){askPrinter(true);return}
  // Save & print is one step. A bill with a warning is shown for confirmation first.
  if(!review&&!(printNow.current&&!cautions)){setPrint(printNow.current);reveal(undefined);confirm(true);warn('');return}
  const shouldPrint=toPrint||printNow.current
  const parts=plan.parts.map(part=>({...part,invoice:v.sales?.find(s=>s.number===part.invoice)?.internalNumber||part.invoice}))
  if(await send('sale',{...d,...(collection?{collection:{method:collection.method,amount:received,parts}}:{}),cash:amounts.cash,upi:amounts.upi,card:amounts.card,...(editing?{revision:editing.versions?.length||0}:{}),invoiceHsn:Object.fromEntries(missing.map(p=>[p.id,codes[p.id]])),
    ...(creating?{newCustomer:{name:personName.trim(),phone:normalized,village:village.trim()}}:{}),
    ...(selected&&selected.village!==village.trim()?{missingVillage:village.trim()}:{})
  }))posted(d.request,shouldPrint)
  else confirm(false)
 }}>
 
 {!review&&<div className="salesTools">{draft.banner} <div className="profitBar">
  <label className="checkline"><input type="checkbox" name="showProfit" checked={visibility.visible} onChange={e=>visibility.toggle(e.target.checked)}/>Show profit and margin</label>
  {showProfit&&<>{r&&<Profit value={combineProfit(estimates)} summary/>}
   <small title="Current purchase rates are treated as GST-inclusive">Excl. GST · Current cost</small></>}
 </div>
</div>}
 <EntryKeys review={review} busy={busy} fresh={fresh?()=>{if(draft.clear())fresh()}:undefined} step={retail?step:undefined} edit={()=>{confirm(false);setPrint(false);printNow.current=false}} print={editing?undefined:printBillNow}/>
 {choosing&&printers.choose&&<article className="printerChoice"><h3>Choose the printer for bills</h3><p>The bill prints as soon as you choose. You only do this once. Change it later in Business, under Invoice printing.</p><div className="actions">{printers.names.map(n=><button type="button" key={n} disabled={busy} onClick={async()=>{if(await send('preferences',{printer:n})){askPrinter(false);printAfter(true)}}}>{n}</button>)}<button type="button" className="secondary" onClick={()=>askPrinter(false)}>Not now</button></div></article>}
 <fieldset disabled={busy||review}>
 <article><h3 className={editing?'editTitle':''}>{editing?'Edit bill '+editing.number:'Invoice Details'}</h3><div className="entryGrid invoiceFields">
 <div className="billLookup"><label htmlFor="invoiceNo">Invoice No</label>
 <div><input id="invoiceNo" name="invoiceNo" autoComplete="off" readOnly={!retail} value={lookupNo??nextNo}
 onFocus={e=>e.target.select()} onChange={e=>{typeNo(e.target.value);reportLookup('')}}
 onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();resetNo()}
  if(retail&&(e.key==='Enter'||e.key==='Tab'&&!e.shiftKey&&lookupNo!==undefined&&lookupNo!==nextNo)){
   e.preventDefault();findBill()
  }
 }}/>
 {retail&&lookupNo!==undefined&&lookupNo!==nextNo&&<><button type="button" onClick={findBill}>Open</button><button type="button" className="secondary" onClick={resetNo}>Reset</button></>}</div>
 {retail&&!review&&<small>Enter a saved bill number and press Enter.</small>}
 {lookupError&&<p role="alert">{lookupError}</p>}</div>
 <label>Date<input name="saleDate" type="date" min={d.period+'-04-01'} max={(d.period+1)+'-03-31'} required value={d.date} onChange={e=>{if(pending){stage(undefined);pickProduct(0)}update({date:e.target.value})}}/></label>
 <label>Price basis<input readOnly value="GST inclusive"/></label>
 {initial?<input type="hidden" name="series" value={d.series}/>:( <label>Invoice series<select name="series" value={d.series} disabled={!!d.lines.length} onChange={e=>{resetNo();stage(undefined);pickProduct(0);search('');update({series:e.target.value,hamali:'0',freight:'0',otherCharges:'0'})}}>{Object.entries(series).map(([k,v])=><option key={k} value={k}>{k} · {v}</option>)}</select></label>)}
  <label>Tax treatment<select name="tax" value={d.tax} onChange={e=>update({tax:e.target.value as Draft['tax'],place:e.target.value==='Local'?localPlace(gstin):''})}><option value="Local">CGST + SGST</option><option value="Interstate">IGST</option></select></label>
 <label>Place of supply<input name="place" aria-invalid={!!taxIssue} placeholder="State code and name" list="supplyStates" required value={d.place} onChange={e=>update({place:e.target.value})}/></label><datalist id="supplyStates">{Object.entries(states).sort(([a],[b])=>Number(b===gstin.slice(0,2))-Number(a===gstin.slice(0,2))||a.localeCompare(b)).map(([k,name])=><option key={k} value={k+' '+name}/>)}</datalist>
 </div><div className="saleOptions" ref={taxBox}>{taxIssue&&<p role="alert">{taxIssue}</p>}
 {d.tax==='Local'&&localPlace(gstin)&&d.place!==localPlace(gstin)&&<button type="button" className="secondary" onClick={()=>update({place:localPlace(gstin)})}>Use {localPlace(gstin)}</button>}</div></article>
 <article className="customerEntry"><div className="customerHead"><h3>Customer Details</h3>
 {!review&&<button className="secondary" type="button" onClick={()=>choose(0)}>Clear customer</button>}</div>
 <div className="entryGrid">
 <label>Phone number (optional)<input name="customerPhone" type="tel" autoComplete="off" placeholder="Enter mobile number" maxLength={24} value={phone} onChange={e=>lookup(e.target.value)}/></label>
 <div className="nameLookup"><label>Customer name<input name="customerName" role="combobox" aria-autocomplete="list" aria-expanded={searchingName&&!!matches.length} aria-controls={searchingName&&matches.length?'customerResults':undefined} aria-activedescendant={matches[cursor]?'customer-'+matches[cursor].id:undefined}
 autoComplete="off" placeholder="Name, village or code" maxLength={120} value={selected?.name||personName}
 onFocus={e=>{if(selected)e.target.select();else showMatches(true)}} onBlur={closeMatches}
 onChange={e=>{if(selected)choose(0);setSeparate('');setName(e.target.value);showMatches(true);highlight(-1)}}
 onKeyDown={e=>{
  if(!searchingName)return
  if(e.key==='Escape'){e.preventDefault();closeMatches();return}
  if(e.key==='Enter'){e.preventDefault();const hit=matches[cursor]||(matches.length===1?matches[0]:undefined);if(hit)choose(hit.id);return}
  if(!matches.length||!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  const next=e.key==='ArrowDown'?(cursor+1)%matches.length:cursor<=0?matches.length-1:cursor-1
  highlight(next);document.getElementById('customer-'+matches[next].id)?.scrollIntoView({block:'nearest'})
 }}/></label>
 {searchingName&&<div className="nameResults">
 {matches.length?<div role="listbox" id="customerResults" aria-label="Matching customers">{matches.map((p,i)=>
 <div role="option" aria-selected={i===cursor} id={'customer-'+p.id} key={p.id} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(p.id)}>
 <strong>{p.name}</strong><span>{[p.village,p.phone,p.code].filter(Boolean).join(' · ')}</span></div>)}</div>:
 <div role="status">{creating?'New customer':'No matching customer.'}</div>}</div>}
 </div>
 <label>Village<input name="customerVillage" autoComplete="off" maxLength={100} placeholder="Village or town" list="villages" value={village} onChange={e=>setVillage(e.target.value)}/><datalist id="villages">{Array.from(new Set(customers.map(c=>c.village.trim()).filter(Boolean))).sort().map(x=><option key={x} value={x}/>)}</datalist></label>
 {locked&&<div><label>Aadhaar number<input name="customerAadhaar" readOnly value={shown||'XXXX XXXX '+(tail||'')}/></label>
 {!review&&<button className="secondary revealId" type="button" onClick={async()=>{
  if(shown)return reveal(undefined)
  try{const party=d.party!,value=await window.customerId!(party);reveal({party,value})}catch{warn('Could not open the saved number.')}
 }}>{shown?'Hide':'Show'} Aadhaar</button>}</div>}</div>
 {selected?<p className="customerStatus linkedCustomer"><span>Linked to {selected.name} · {selected.code}</span>{previousBalance!==undefined&&<PreviousBalance amount={previousBalance}/>}</p>:ambiguous?<p>Similar records found. Choose a match in Customer name or <button type="button" className="secondary" onClick={()=>setSeparate(query)}>Create separate customer</button></p>:creating?<p className="customerStatus">New customer · Saved automatically when you confirm the sale.</p>:
 eligible.length>1?<label>Shared phone · Choose customer<select name="sharedPhone" value="" onChange={e=>choose(+e.target.value)}><option value="">Choose an account</option>{eligible.map(p=><option value={p.id} key={p.id}>{p.name} · {p.village} · {p.code}</option>)}</select></label>:
 normalized?<p className="warn">{issue}</p>:<p>Search by phone, name, village or code. {official&&d.series[0]==='F'?'Official fertilizer bills need a name and village.':'Leave blank for a walk-in sale.'}</p>}
 {(outstanding||collection)&&<div className="collectPrevious">
  <label className="checkline"><input type="checkbox" name="collectPrevious" checked={!!collection} disabled={!collection&&!plan.limit}
   onChange={e=>{warn('');collect(e.target.checked?{amount:(plan.limit/100).toFixed(2),method:'Cash'}:undefined)}}/>Collect previous balance</label>
  {!plan.limit&&<small>No eligible opening balance or unpaid invoices on this date.</small>}
  {collection&&<>
   <label>Received ₹<input name="previousAmount" type="number" min="0.01" max={plan.limit/100} step="0.01" required value={collection.amount}
    onFocus={e=>e.target.select()} onChange={e=>{warn('');collect({...collection,amount:e.target.value})}}/></label>
   <label>Method<select name="previousMethod" value={collection.method} onChange={e=>collect({...collection,method:e.target.value})}>
    {['Cash','UPI','Card','Bank'].map(m=><option key={m}>{m}</option>)}</select></label>
   {invalidCollection?<span role="alert">Enter a positive amount up to {fmt(plan.limit)} or untick collection.</span>:
    <><strong>Previous due left {fmt(-Number(previousBalance)-received)}</strong>
     {r&&r.due>=0&&<span>Due after sale {fmt(-Number(previousBalance)-received+r.due)} · Total received {fmt(received+r.total-r.due)}</span>}</>}
  </>}
 </div>}
 </article>
 {!review&&<article><div className="customerHead itemHead"><h3>Add Items</h3><label className="checkline"><input type="checkbox" name="allowShortage" checked={!!d.allowShortage} disabled={d.lines.some(l=>l.lot<0)} onChange={e=>{const enabled=e.target.checked
 if(!enabled&&staged&&!usable(staged)){stage(undefined);pickProduct(0)}
 if(enabled&&picked&&!pending){
  const next=batches.find(b=>dated(b)&&plainStock(b))
  if(next)stage(preview(next.id))
  else if(!known.has(picked.id))stage({lot:-picked.id,rate:d.series.endsWith('W')&&defaults(picked.id)?.wholesale||String(picked.sell/1000),gst:defaults(picked.id)?.gst||'',quantity:'1',discount:'0'})
 }
 update({allowShortage:enabled})}}/>Allow negative stock</label></div>
 <div className="entryGrid saleFields itemColumns">
 <div className="nameLookup"><label>Product<input ref={input} name="saleItem" autoComplete="off" role="combobox" aria-autocomplete="list"
 aria-expanded={itemsOpen&&!!available.length} aria-controls={itemsOpen&&available.length?'stockResults':undefined}
 aria-activedescendant={itemsOpen&&available[itemIndex]?'stock-'+available[itemIndex].id:undefined}
 placeholder="Name, SKU or batch · F2" value={picked?.name||q}
 onFocus={e=>{e.target.select();openItems(true)}} onClick={()=>openItems(true)} onBlur={closeItems}
 onChange={e=>{search(e.target.value);stage(undefined);pickProduct(0);openItems(true);setItemIndex(-1);warn('')}}
 onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();closeItems();return}
  if(e.key==='Enter'){
   e.preventDefault()
   const hit=available[itemIndex]||(available.length===1?available[0]:undefined)
   if(itemsOpen&&hit)selectItem(hit);else openItems(true)
   return
  }
  if(!available.length||!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault();openItems(true)
  const next=e.key==='ArrowDown'?(itemIndex+1)%available.length:itemIndex<=0?available.length-1:itemIndex-1
  setItemIndex(next);document.getElementById('stock-'+available[next].id)?.scrollIntoView?.({block:'nearest'})
 }}/></label>
 {itemsOpen&&!!available.length&&<div className="nameResults stockResults" role="listbox" id="stockResults" aria-label="Matching stock">
 {available.map((b,i)=><div role="option" id={'stock-'+b.id} key={b.id} aria-selected={itemIndex===i}
 onMouseDown={e=>e.preventDefault()} onClick={()=>selectItem(b)}>
 <strong>{b.p.name}</strong>
 <span>{b.p.sku} · Available stock {Math.max(0,Math.min(itemStock.get(b.id)||0,b.group.filter(usable).reduce((sum,l)=>sum+Math.round(l.qty*1000),0)))/1000} {b.p.unit} · ₹{d.series.endsWith('W')&&defaults(b.product)?.wholesale||b.p.sell/1000} · GST {defaults(b.product)?.gst||'—'}%</span>
 </div>)}</div>}</div>
 <label>Batch number<select name="saleBatch" disabled={!picked} value={manual||eligibleLots.length<=1?pending?.lot||'':''} onChange={e=>{
  const choice=Number(e.target.value)||eligibleLots[0]?.id||fallback?.id
  setManual(!!e.target.value);stage(choice?{...preview(choice),...(pending?{quantity:pending.quantity,rate:pending.rate}:{})}:undefined)
 }}>
 <option value="" aria-label="Automatic allocation">{eligibleLots.length>1?'Automatic · oldest first':''}</option>
 {batches.map(b=><option key={b.id} value={b.id} disabled={!selectable(b)}>{[batchLabel(b.number),!printedBatch(b.number)&&batchDates(b)].filter(Boolean).join(' · ')}{expired(b)?' · expired':''}</option>)}</select></label>
 <label>{staged&&staged.qty<0?'Shortage':'On hand'}<input name="saleOnHand" readOnly value={picked?((manual||eligibleLots.length<=1)&&staged?Math.abs(staged.qty):Math.max(0,availableUnits/1000))+' '+picked.unit:''}/></label>
 <label>Mfg<input name="saleMade" readOnly value={staged?.made?.split('-').reverse().join('-')||''}/></label>
 <label>Exp<input name="saleExpiry" readOnly value={staged?.expiry?.split('-').reverse().join('-')||''}/></label>
 {(['quantity','rate','gst'] as const).map(k=><div key={k} className="itemRateField"><label>{{quantity:'Quantity',rate:'Rate ₹',gst:'GST %'}[k]}<input type="number" name={'add'+k} min="0" step="any" readOnly={k==='gst'} disabled={!pending&&k!=='gst'} value={k==='gst'&&picked?defaults(picked.id)?.gst||'':pending?.[k]||''} onChange={e=>pending&&stage({...pending,[k]:e.target.value})}/></label>{k==='rate'&&<PreviousRate price={rates.get(product)}/>}</div>)}
 <label>Taxable value<input readOnly value={estimate?fmt(estimate.base):''}/></label>
 {(d.tax==='Local'?['cg','sg'] as const:['ig'] as const).map(k=><label key={k}>{k.toUpperCase()}ST<input readOnly value={estimate?fmt(estimate[k]):''}/></label>)}
 <label>Total<input readOnly value={estimate?fmt(estimate.total):'—'}/></label>
 <button data-add type="button" disabled={!pending||!pending.gst||!(+pending.quantity>0&&+pending.rate>0)} onClick={()=>pending&&add(pending.lot)}>+ Add Item</button></div>

 {picked&&pending&&estimate&&belowCost(costRate(picked),pending.quantity,pending.gst,estimate.base)&&<p className="billCaution" role="status">Below purchase cost · Check the selling rate before adding this item.</p>}
 {showProfit&&picked&&pending&&estimate&&<div className="profitPreview">Selected item · <Profit value={estimateProfit(pending,estimate.base,costRate(picked))}/></div>}
 {picked&&batches.some(b=>b.qty>0&&expired(b))&&<p className="warn">Expired stock of this item cannot be sold. Return it to the supplier or write it off in Inventory.</p>}
 {picked&&!batches.some(selectable)&&<p>No eligible stock. Tick Allow negative stock to continue.</p>}
 {picked&&!defaults(picked.id)?.gst&&<p role="alert">Enter the GST rate in Products before adding this item. Use 0 for a verified zero rate.</p>}
 {pending&&!(Number(pending.rate)>0)&&<p className="warn">This item has no positive selling rate. Enter the verified rate before adding it.</p>}
 {!available.length&&<p>No more matching batches. Check the selected series and available inventory.</p>}
</article>}
 <article className="stocktable"><h3>Invoice Items</h3>
 <table className="entryLines"><thead><tr>{['Item','Batch','On hand','Mfg','Exp','Qty','Rate','Discount ₹','Taxable value','GST %',...(d.tax==='Local'?['CGST','SGST']:['IGST']),'Total','Action'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
 {!d.lines.length&&<tr><td colSpan={d.tax==='Local'?14:13}>Add a product to start the invoice.</td></tr>}
 {d.lines.map((l,i)=>{
 const b=lots.find(b=>b.id===l.lot)!,x=r?.lines[i]
 const cell=(k:'quantity'|'rate'|'discount'|'gst')=><td><input type="number" aria-label={k+' '+(i+1)} name={k+i} readOnly={k==='gst'} min={k==='quantity'||k==='rate'?'0.001':'0'} step={k==='quantity'||k==='rate'?'0.001':'0.01'} max={k==='quantity'&&!d.allowShortage?b.qty:k==='gst'?100:undefined} required value={l[k]} onChange={e=>line(i,{[k]:e.target.value})}/>{k==='rate'&&<PreviousRate price={rates.get(b.product)}/>}</td>
 return <tr key={l.lot}><td>{b.p.name}{estimates[i]&&estimates[i]!.cost>estimates[i]!.base&&<small className="warn">Below cost</small>}{showProfit&&x&&<Profit value={estimates[i]}/>}{+l.quantity>b.qty&&<small className="warn">Shortage {Math.round((+l.quantity-b.qty)*1000)/1000} {b.p.unit} after sale</small>}</td><td>{batchLabel(b.number)}</td><td>{b.qty} {b.p.unit}</td><td>{b.made.split('-').reverse().join('-')}</td><td>{b.expiry.split('-').reverse().join('-')}</td>{cell('quantity')}{cell('rate')}{cell('discount')}<td>{x?fmt(x.base):'—'}</td>{cell('gst')}{(d.tax==='Local'?['cg','sg'] as const:['ig'] as const).map(k=><td key={k}>{x?fmt(x[k]):'—'}</td>)}<td>{x?fmt(x.total):'—'}</td><td>{!review&&<button className="secondary" aria-label="Remove batch" type="button" onClick={()=>update({lines:d.lines.filter(y=>y.lot!==l.lot)})}><Trash2 size={16}/></button>}</td></tr>})}
 </tbody></table>
 {missing.map(p=><label key={p.id}>HSN for {p.name} · this invoice only<input name={'invoiceHsn'+p.id} inputMode="numeric" required maxLength={8} pattern="[0-9]{4}([0-9]{2}){0,2}" placeholder="Enter the verified HSN or update Products" value={codes[p.id]||''} onChange={e=>setCodes({...codes,[p.id]:e.target.value})}/></label>)}</article>
 <article className="adjustments settlementLine">
 {money('Bill discount ₹','discount')}
 {d.series.startsWith('F')&&<>{money('Hamali ₹','hamali')}{money('Freight ₹','freight')}{money('Other charges ₹','otherCharges')}</>}
 <label className="checkline"><input name="round" type="checkbox" checked={d.round} onChange={e=>update({round:e.target.checked})}/>Round to ₹1</label>
 {keys.map((k,i)=><div className="method" key={k}>
 <label><input type="checkbox" name={'use_'+k} checked={enabled[k]} onChange={()=>toggle(k)}/>{['Cash','UPI','Card','Credit'][i]} ₹</label>
 <input type="number" name={k} aria-label={k+' amount'} min="0" step="0.01" required disabled={!enabled[k]} value={enabled[k]?amounts[k]:''} onFocus={e=>e.target.select()} onChange={e=>enter(k,e.target.value)}/>
 </div>)}
 </article>
 </fieldset>
 {!!losses.length&&<p role="alert" className="billCaution">Below cost after discounts and charges · {losses.join(', ')}. Check the rate before confirming.</p>}
 {futureDate(d.date)&&<p role="alert" className="billCaution">The bill date {d.date.split('-').reverse().join('-')} is in the future. Check the date before confirming.</p>}
 {duplicate&&<p role="alert" className="billCaution">Possible duplicate of {duplicate}. Same {d.party?'customer':'walk-in sale'}, date, products, quantities and total. Confirm only if this is a separate sale.</p>}
 {review&&r?<article><h3>Confirm sale</h3>{collection&&<div className="collectionReview">
  <strong>Previous balance payment · {collection.method} {fmt(received)}</strong>
  <p>{plan.parts.map(x=>(x.invoice||'Opening balance')+' '+fmt(x.value)).join(' · ')}</p>
  <p>New bill payment {fmt(r.total-r.due)} · Total received {fmt(received+r.total-r.due)}</p>
 </div>}<Totals d={d} r={r}/><p>{editing?'Confirming replaces this bill and adjusts stock and payment totals.':'Confirming saves this invoice and deducts stock.'} The latest bill updates the product’s {d.series.endsWith('W')?'wholesale':'selling'} rate before discounts.</p></article>:
 <article className="saleSummary"><div><div>Subtotal<strong>{fmt(r?.base||0)}</strong></div>{d.tax==='Local'?<><div>CGST<strong>{fmt(r?.cg||0)}</strong></div><div>SGST<strong>{fmt(r?.sg||0)}</strong></div></>:<div>IGST<strong>{fmt(r?.ig||0)}</strong></div>}
 {!!r?.rounding&&<div>Round-off<strong>{fmt(r.rounding)}</strong></div>}
 <div>Grand Total<strong>{fmt(r?.total||0)}</strong></div></div></article>}
 {(error||problem||formal)&&<p role="alert">{error||problem||formal}</p>}
 <div className="actions saleSave">{review&&<button type="button" className="secondary" onClick={()=>{confirm(false);setPrint(false);printNow.current=false}}>Edit sale</button>}{!editing&&!review&&<button data-print type="button" disabled={busy||!r} onClick={printBillNow}><Printer size={16}/>Save & Print</button>}<button data-submit className={editing||review?undefined:'secondary'} disabled={busy||!r}><Save size={16}/>{editing?(review?'Confirm changes':'Review changes'):(review?(toPrint?'Confirm & print':'Confirm sale'):'Save Invoice')}</button></div>
 </form>
}

