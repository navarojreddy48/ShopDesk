import {showDate,dateText} from '../shared/dates'
import {suggestRate,purchaseMatch,futureDate} from '../shared/entryChecks'
import {PreviousRate,previousRates} from './previousRates'
import {useEntryDraft} from './drafts'
import {PreviousBalance} from './previousBalance'
import {emptyCharges,priceBill,purchaseAmount} from '../shared/billCharges'
import {EntryKeys} from './entryKeys'
import {printedBatch,noBatch,batchLabel,plainStock} from '../shared/stockFlow'
import {batchDates} from './batchDates'
import {LocalCopy} from './localCopy'
import {ProductForm} from './inventory'
import {useState,useEffect,useRef,useMemo} from 'react'
import {Plus,Trash2} from 'lucide-react'
import type {Command,PriorSource,View} from '../shared/types'
import {yearName} from '../shared/yearOpening'
import {supplierAccount,money} from '../shared/payables'
type Props={saveError?:string,category?:string,v:View,busy:boolean,send:(cmd:Command,input?:unknown)=>Promise<boolean>}
const labels={Bill:'Purchase bill',Receipt:'Goods receipt',Return:'Purchase return',Payment:'Supplier payment'}
const hints={
 Receipt:'Record a delivery challan (DC). Leave the batch blank for unnumbered items. Enter the supplier bill separately.',
 Bill:'Match the bill to unbilled DC quantities. Enter GST-inclusive rates before discounts and extra charges.',
 Return:'Choose a bill line for billed goods, or a DC for unbilled goods. Only billed goods can reduce the amount owed.',
 Payment:'Record a payment already made to the supplier. No bank transfer is initiated. This reduces the overall supplier balance.'
}
type Kind=keyof typeof labels
type Row={selling:string,rate?:string,discount?:string,product:number,query:string,key:number,quantity:string,amount:string}

const empty=():Row=>({selling:'',product:0,query:'',key:0,quantity:'',amount:'',rate:'',discount:'0'})
function paise(value:string){
 const [a,b='']=value.split('.')
 return BigInt(a||0)*100n+BigInt(b.padEnd(2,'0'))
}
export function PurchaseDesk(props:Props){
 const {v}=props
 const [id,choose]=useState(0),[term,find]=useState('')
 const suppliers=v.book!.people.filter(p=>['Supplier','FarmerSupplier','Both'].includes(p.kind))
 const party=suppliers.find(p=>p.id===id)||suppliers[0]
 if(!v.profile!.active)return <article>Choose a financial year in Business before posting purchases.</article>
 if(!party)return <article>Create a supplier in Suppliers to begin.</article>
 const matching=suppliers.filter(p=>p.id===party.id||[p.name,p.code,p.phone,p.gstin].join(' ').toLowerCase().includes(term.toLowerCase()))
 const supplierCard=(balance:bigint)=><article><div className="supplierHeading"><h3>Supplier Details</h3><PreviousBalance amount={balance} supplier/></div><div className="entryGrid">
 <label>Find supplier<input name="findSupplier" value={term} placeholder="Name, phone or GSTIN" onChange={e=>find(e.target.value)}/></label><label>Select Supplier<select name="supplier" value={party.id} onChange={e=>choose(+e.target.value)}>{matching.map(p=><option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}</select></label>
 <label>Supplier Phone<input readOnly value={party.phone||'—'}/></label><label>Supplier GST No<input readOnly value={party.gstin||'—'}/></label></div></article>
 return <Register selectSupplier={id=>{choose(id);find('')}} supplierCard={supplierCard} {...props} party={party.id} period={v.profile!.active}/>
}
type PurchaseDoc=NonNullable<View['purchases']>['docs'][number]
function Register({selectSupplier,existing,done,saveError,supplierCard,category,party,period,v,busy,send}:Props&{selectSupplier?:(id:number)=>void,existing?:PurchaseDoc,done?:()=>void,supplierCard:(balance:bigint)=>React.ReactNode,party:number,period:number}){
 const [margin,setMargin]=useState('10')
 const lastSupplier=useRef(party)
 const priorLines=existing?v.purchases!.lines.filter(l=>l.document===existing.id):[]
 const [kind,mode]=useState<Kind>(existing?.kind||'Bill'),[rows,update]=useState<Row[]>(()=>existing?priorLines.map((l,i)=>({
  product:v.inventory!.lots.find(b=>b.id===l.lot)!.product,query:'',key:l.source??l.lot!,quantity:String(l.quantity/1000),selling:existing.adjustments?.sellingRates?.[i]??'',rate:existing.adjustments?.rates?.[i]||undefined,discount:existing.adjustments?.discounts[i],amount:existing.adjustments?.amounts[i]??(l.amount/100).toFixed(2)
 })):[empty()])
 const [matchReceipt,setMatchReceipt]=useState(existing?.kind==='Bill'&&!!priorLines[0]?.source)
 const receiving=kind==='Receipt'||kind==='Bill'&&!matchReceipt
 const linkedSource=kind==='Return'||kind==='Bill'&&matchReceipt
 const [ref,reference]=useState(existing?.ref||''),[note,reason]=useState(existing?.note||''),[review,show]=useState(false)
 const [request,renew]=useState(()=>crypto.randomUUID())
 const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
 const min=period+'-04-01',max=(period+1)+'-03-31'
 const [date,day]=useState(existing?.date||(today>=min&&today<=max?today:''))
 const historyRates=useMemo(()=>previousRates(v,'purchase',party,date,existing?.request),[v,party,date,existing])
 const {impact,initial,due}=supplierAccount(v,party)
 const docs=new Map(impact.map(d=>[d.id,d]))
 const lines=v.purchases!.lines.filter(l=>docs.has(l.document))
 const balances=new Map<number,number>()
 for(const m of v.inventory!.moves)balances.set(m.lot,(balances.get(m.lot)||0)+(m.kind==='Decrease'?-m.quantity:m.quantity))
 const lots=v.inventory!.lots.map(l=>{
  const product=v.inventory!.products.find(p=>p.id===l.product)!
  return {...l,balance:(balances.get(l.id)||0)/1000,unit:product.unit,category:product.category,text:product.name+' · '+product.sku+(printedBatch(l.number)?' / '+l.number:'')+' ('+product.unit+')'}
 })
 const lotName=(id:number|null)=>lots.find(x=>x.id===id)?.text||'—'
 const used=new Map<number,number>()
 for(const l of lines)if(l.source&&l.document!==existing?.id)used.set(l.source,(used.get(l.source)||0)+l.quantity)
 for(const [id,n] of Object.entries(v.sourceUse||{}))used.set(+id,(used.get(+id)||0)+n)
 // Last year's receipts and bills are loaded only when this entry needs a source document.
 const [earlier,loadEarlier]=useState<PriorSource[]>([])
 const crossing=linkedSource&&!!v.yearPlan?.revision&&!!window.priorEntries
 useEffect(()=>{
  let current=true
  if(crossing)window.priorEntries!().then(x=>{if(current)loadEarlier(x?.sources||[])}).catch(()=>{if(current)warn('Last year’s receipts could not be loaded.')})
  return ()=>{current=false}
 },[crossing])
 type Source={id:number,lot:number|null,quantity:number,left:number,doc:{kind:string,ref:string}}
 const remaining=[...lines.map((l):Source=>({...l,doc:docs.get(l.document)!,left:l.quantity-(used.get(l.id)||0)})),
  ...(crossing?earlier:[]).filter(l=>l.party===party).map((l):Source=>({...l,doc:{kind:l.kind,ref:l.ref+' (FY '+yearName(period-1)+')'},left:l.left-(used.get(l.id)||0)}))].filter(l=>l.left>0)
 const pending=remaining.filter(l=>l.doc.kind==='Receipt')
 const sources=remaining.filter(l=>l.doc.kind==='Receipt'||kind==='Return'&&l.doc.kind==='Bill')
 const eligible=new Set(lots.filter(l=>!/^\[(UNALLOCATED|CHECK)\]/.test(l.number)&&(!category||l.category===category)).map(l=>l.id))
 const byLot=new Map(lots.map(l=>[l.id,l]))
 const lotLabel=(b:typeof lots[number])=>[batchLabel(b.number),batchDates(b)].filter(Boolean).join(' · ')
 const options=receiving?lots.filter(l=>eligible.has(l.id)).map(l=>({id:l.id,lot:l,label:lotLabel(l)})):
 sources.filter(l=>eligible.has(l.lot!)).map(l=>{
  const batch=byLot.get(l.lot!)!
  return {id:l.id,lot:batch,label:lotLabel(batch)+' · '+(l.doc.kind==='Receipt'?'DC ':'Bill ')+l.doc.ref+' · '+l.left/1000+' left'}
 })
 const groups=new Map<number,typeof options>()
 for(const option of options){
  const id=option.lot.product
  if(!groups.has(id))groups.set(id,[])
  groups.get(id)!.push(option)
 }
 const exactRates=new Map(v.masters?.details.filter(m=>m.kind==='product'&&m.exactBuy).map(m=>[m.id,m.exactBuy]))
 const purchaseRate=(p:{id:number,buy:number})=>exactRates.get(p.id)??(p.buy>0?String(p.buy/1000):'')
 const products=v.inventory!.products.filter(p=>kind==='Receipt'||kind==='Bill'?(!category||p.category===category):groups.has(p.id))
 for(const p of products)if(!groups.has(p.id))groups.set(p.id,[])
 const productDialog=useRef<HTMLDialogElement>(null)
 const [creating,createProduct]=useState(-1),[newSku,setSku]=useState(''),[attempted,markAttempt]=useState(false)
 useEffect(()=>{
  if(creating<0)return
  if(!productDialog.current?.open)productDialog.current?.showModal()
  if(!newSku)return
  const product=products.find(p=>p.sku===newSku)
  if(!product)return
  update(old=>old.map((r,i)=>i===creating?{...r,product:product.id,query:'',key:-product.id,rate:kind==='Bill'?purchaseRate(product):''}:r))
  productDialog.current?.close();createProduct(-1);setSku('');warn('')
  requestAnimationFrame(()=>document.getElementsByName('qty'+creating)[0]?.focus())
 },[creating,newSku,v.inventory])
 const addProduct=(i:number)=><button type="button" className="secondary" onClick={()=>{close();markAttempt(false);createProduct(i)}}><Plus size={16}/>New product</button>
 const dialog=useRef<HTMLDialogElement>(null)
 const [editing,editBatch]=useState(-1),[batchError,reportBatch]=useState(''),[savedBatch,justSaved]=useState<{number:string,made:string,expiry:string}>()
 const sameBatch=(l:{number:string,made:string,expiry:string},b:{number:string,made:string,expiry:string})=>printedBatch(b.number)?l.number.toUpperCase()===b.number:!printedBatch(l.number)&&l.made===b.made&&l.expiry===b.expiry
 useEffect(()=>{
  if(editing<0)return
  if(!dialog.current?.open)dialog.current?.showModal()
  if(!savedBatch)return
  const target=rows[editing]
  const created=v.inventory!.lots.find(l=>l.product===target.product&&sameBatch(l,savedBatch))
  if(!created)return
  update(old=>old.map((r,index)=>index===editing?{...r,key:created.id}:r))
  dialog.current?.close();editBatch(-1);justSaved(undefined);warn('')
  queueMicrotask(()=>document.getElementsByName('qty'+editing)[0]?.focus())
 },[editing,savedBatch,v.inventory])

 const allBatches=new Map<number,typeof lots>()
 for(const b of lots)if(b.number!=='[UNALLOCATED]'){
  if(!allBatches.has(b.product))allBatches.set(b.product,[])
  allBatches.get(b.product)!.push(b)
 }
 const rates=new Map(v.masters!.details.filter(x=>x.kind==='product').map(x=>[x.id,x.data.gst]))
 const [open,expand]=useState(-1),[cursor,highlight]=useState(-1)
 const close=()=>{expand(-1);highlight(-1)}
 const direct=(r:Row)=>receiving&&r.product>0&&r.key===-r.product&&groups.has(r.product)
 const source=(r:Row)=>sources.find(l=>l.id===r.key)
 const hasMoney=(r:Row)=>kind==='Bill'||kind==='Payment'||kind==='Return'&&source(r)?.doc.kind==='Bill'
 const methods=['cash','upi','card','credit'] as const
 type Method=typeof methods[number]
 const saved=existing?.adjustments?.payment
 const decimal=(n:bigint)=>String(n/100n)+'.'+String(n%100n).padStart(2,'0')
 const [enabled,enable]=useState<Record<Method,boolean>>({cash:saved?!!saved.cash:!existing,upi:!!saved?.upi,card:!!saved?.card,credit:saved?!!saved.credit:!!existing})
 const [manual,setManual]=useState<Partial<Record<Method,string>>>(()=>saved?Object.fromEntries(methods.map(k=>[k,decimal(BigInt(saved[k]))])):{})
 const [auto,setAuto]=useState<Method|undefined>(()=>methods.find(k=>enabled[k]))
 function resetPayments(){
  enable({cash:true,upi:false,card:false,credit:false});setManual({});setAuto('cash')
 }
 const [fees,setFees]=useState(()=>existing?.adjustments??{...emptyCharges(),round:!existing})
 function reset(next:Kind){
  setFees(emptyCharges());resetPayments()
  close();setMatchReceipt(false);mode(next);update([empty()]);reference('');reason('');show(false);renew(crypto.randomUUID())
 }
 const unitRate=(r:Row)=>r.rate??(+r.quantity>0&&+r.amount>0?String(Number((+r.amount/+r.quantity).toFixed(6))):'')
 const change=(i:number,patch:Partial<Row>)=>update(rows.map((r,j)=>{
  if(j!==i)return r
  const next={...r,...patch}
  if(kind==='Bill'){
   if(patch.amount!==undefined&&patch.rate===undefined)next.rate=undefined
   else if(patch.quantity!==undefined||patch.rate!==undefined){
    next.rate=patch.rate??unitRate(r)
    next.amount=purchaseAmount(next.quantity,next.rate)
   }
  }
  return next
 }))
 const valid=rows.every(r=>!hasMoney(r)||/^\d{1,10}(\.\d{1,2})?$/.test(r.amount))
 const adjustments=kind==='Bill'?{...fees,sellingRates:rows.map(r=>r.selling),rates:rows.map(r=>r.rate??''),amounts:rows.map(r=>r.amount),discounts:rows.map(r=>r.discount??'0')}:undefined
 let priced:ReturnType<typeof priceBill>|undefined,chargeError=''
 if(adjustments&&valid)try{priced=priceBill(adjustments)}catch(e){chargeError=(e as Error).message}
 const total=priced?priced.total:valid?rows.reduce((n,r)=>n+(hasMoney(r)?paise(r.amount):0n),0n):0n
 const duplicate=kind==='Bill'&&party?purchaseMatch(v,party,period,date,ref,existing?.request||request,rows,total):undefined
 const values={cash:'0',upi:'0',card:'0',credit:'0'}
 const payment={cash:0,upi:0,card:0,credit:0}
 let paymentError='',entered=0n
 for(const k of methods)if(enabled[k]&&k!==auto){
  const raw=manual[k]??'0'
  values[k]=raw
  if(!/^\d{1,12}(\.\d{1,2})?$/.test(raw||'0'))paymentError='Use up to two decimal places for payments.'
  else{const n=paise(raw);payment[k]=Number(n);entered+=n}
 }
 if(auto&&total>=entered){values[auto]=decimal(total-entered);payment[auto]=Number(total-entered)}
 if(entered>total)paymentError='Payments exceed the purchase total.'
 const paid=BigInt(payment.cash)+BigInt(payment.upi)+BigInt(payment.card)
 const outstanding=total-paid
 if(!paymentError&&BigInt(payment.credit)!==outstanding)paymentError='Amounts must equal the bill total. Tick Credit to carry the remainder.'
 function toggleMethod(k:Method){
  const next={...enabled,[k]:!enabled[k]}
  enable(next);setManual({...values,[k]:'0'})
  setAuto(next.credit?'credit':methods.find(m=>next[m]&&m!==k)??methods.find(m=>next[m]))
  if(next[k])queueMicrotask(()=>{const el=document.querySelector<HTMLInputElement>('.buyWork [name='+k+']');el?.focus();el?.select()})
 }
 function changeAmount(k:Method,raw:string){
  setManual({...values,[k]:raw})
  const other=k!=='credit'&&enabled.credit?'credit':methods.find(m=>m!==k&&enabled[m])
  if(!other&&k!=='credit'&&raw&&Number(raw)*100<Number(total)){
   enable({...enabled,credit:true});setAuto('credit')
  }else setAuto(other)
 }
 const previousBalance=due-(existing?docs.get(existing.id)!.value:0n)
 const after=previousBalance+(kind==='Bill'?outstanding:-total)
 const blocked=kind!=='Payment'&&!products.length
 useEffect(()=>{
  if(lastSupplier.current===party)return
  lastSupplier.current=party
  if(kind!=='Receipt'){update([empty()]);setFees(emptyCharges());resetPayments()}
  show(false);close();chooseMatch(false);warn('');renew(crypto.randomUUID())
 },[party])
 const [problem,warn]=useState('')
 const [filter,search]=useState('')
 const [opened,openEntry]=useState<PurchaseDoc|string>(),[choosing,chooseMatch]=useState(false)
 const canLookup=!existing&&(kind==='Receipt'||kind==='Bill')
 const query=ref.trim().toUpperCase()
 const supplier=(id:number)=>v.book!.people.find(p=>p.id===id)!
 const candidates=canLookup&&query?[
  ...v.purchases!.docs.filter(d=>(d.kind==='Bill'||d.kind==='Receipt')&&d.period===period&&d.ref.toUpperCase()===query)
   .map(d=>({key:d,label:labels[d.kind]+' · '+d.ref+' · '+supplier(d.party).name+' · '+supplier(d.party).code+' · '+showDate(d.date)})),
  ...(v.originals||[]).filter(o=>['DR','PV'].includes(o.type)&&o.date>=min&&o.date<=max&&
   [o.ref,o.ref.split('/').slice(1).join('/'),o.ref.split('/').at(-1)!].some(x=>x.toUpperCase()===query))
   .map(o=>({key:o.id,label:o.status+' · '+o.ref+' · '+o.party+' · '+showDate(o.date)}))
 ]:[]
 function lookup(){
  if(!candidates.length){warn('No saved bill or receipt found. Continue entering a new reference or check the financial year.');return}
  warn('');chooseMatch(candidates.length>1)
  if(candidates.length===1)openEntry(candidates[0].key)
 }
 const draft=useEntryDraft(period+'/purchase/'+(category||'all')+'/'+kind+(existing?'/'+existing.fingerprint:''),existing?.request||request,
  {party,rows,matchReceipt,ref,note,request,date,enabled,manual,auto,fees},s=>{
   if(!v.book!.people.some(p=>p.id===s.party&&p.kind!=='Customer'))return false
   if(s.rows.some(r=>r.product&&!v.inventory!.products.some(p=>p.id===r.product)))return false
   lastSupplier.current=s.party;selectSupplier?.(s.party);update(s.rows);setMatchReceipt(s.matchReceipt)
   reference(s.ref);reason(s.note);renew(s.request);day(s.date);enable(s.enabled);setManual(s.manual)
   setAuto(s.auto);setFees(s.fees);show(false);warn('');close()
   return true
  },lastSupplier.current!==party,!existing&&kind==='Bill'?{busy,
   fresh:()=>{reset(kind);day(today>=min&&today<=max?today:'');warn('');chooseMatch(false);search('')},
   label:s=>[supplier(s.party)?.name||'Supplier unavailable',s.ref,showDate(s.date),s.rows[0]?.query].filter(Boolean).join(' · ')
  }:undefined)
 if(opened){
  const back=()=>{openEntry(undefined);chooseMatch(false);reference('');warn('')}
  const button=<button type="button" disabled={busy} className="secondary" onClick={back}>Back to draft</button>
  if(typeof opened==='string'){
   const original=v.originals?.find(o=>o.id===opened)
   return <>{button}{original?<LocalCopy original={original} v={v} send={send} busy={busy}/>:<p>Original unavailable.</p>}</>
  }
  const vendor=supplier(opened.party)
  const own=v.purchases!.lines.filter(l=>l.document===opened.id)
  const linked=v.purchases!.lines.some(l=>own.some(x=>x.id===l.source))||own.some(x=>v.sourceUse?.[x.id])
  const reviewed=v.tax?.some(t=>t.document===opened.id)
  const moved=own.some(l=>l.movement&&v.inventory!.moves.some(m=>m.lot===l.lot&&m.id>l.movement!))
  const reason=linked?'linked bills or returns':reviewed?'a GST review':moved?'later stock movements':''
  return <>{button}<h3>{labels[opened.kind]} · {opened.ref}</h3>
   {reason?<article><p>This entry is read-only because it has {reason}.</p><b>{vendor.name} · {showDate(opened.date)}</b>
   {own.map(l=><p key={l.id}>{lotName(l.lot)} × {l.quantity/1000} · {money(BigInt(l.amount))}</p>)}<p>{opened.note}</p></article>:
   <Register existing={opened} done={back} saveError={saveError} v={v} busy={busy} send={send} period={period} party={opened.party}
    supplierCard={balance=><article><div className="supplierHeading"><h3>Supplier Details</h3><PreviousBalance amount={balance} supplier/></div><strong>{vendor.name} · {vendor.code}</strong><p>{vendor.phone} {vendor.gstin}</p></article>}/>}</>
 }
 return <>
 {creating>=0&&<dialog className="batchEditor purchaseProductEditor" aria-label="New product" ref={productDialog} onCancel={e=>{if(busy)e.preventDefault();else{productDialog.current?.close();createProduct(-1)}}}>
 <ProductForm v={v} busy={busy} category={category} initialName={rows[creating].query.trim()} error={attempted?saveError:''}
 send={(cmd,data)=>{markAttempt(true);return send(cmd,data)}} close={()=>{productDialog.current?.close();createProduct(-1)}} onCreated={setSku}/>
 </dialog>}
 {editing>=0&&<dialog className="batchEditor" aria-labelledby="batchHeading" ref={dialog} onCancel={e=>{if(busy)e.preventDefault();else{dialog.current?.close();editBatch(-1)}}}>
 <form onSubmit={async e=>{
  e.preventDefault()
  if(busy)return
  const fields=new FormData(e.currentTarget)
  const number=String(fields.get('number')).trim().toUpperCase()||noBatch,made=String(fields.get('made')),expiry=String(fields.get('expiry'))
  const product=rows[editing].product
  if(!number||number.length>48||/^\[(UNALLOCATED|CHECK)\]/.test(number))return reportBatch('Enter a valid batch number.')
  const same=lots.find(l=>l.product===product&&sameBatch(l,{number,made,expiry}))
  if(same&&!printedBatch(number))return justSaved(same)
  if(same)return reportBatch('This batch already exists. Select it from Batch number.')
  if(made&&expiry&&made>expiry)return reportBatch('Expiry must be on or after manufacture.')
  if(await send('lot',{product,number,made,expiry}))justSaved({number,made,expiry})
  else reportBatch('Could not save the batch. Check the number and dates.')
 }}>
 <h3 id="batchHeading">New batch</h3>
 <strong>{products.find(p=>p.id===rows[editing].product)?.name}</strong>
 <label>Batch number (optional)<input autoFocus name="number" maxLength={48} autoComplete="off"/></label>
 <div className="fields"><label>Mfg date (optional)<input name="made" type="date"/></label><label>Exp date (optional)<input name="expiry" type="date"/></label></div>
 <p>Leave any of these blank if the pack or bill does not show it. Saving creates an empty batch. Stock increases when you confirm this goods receipt.</p>
 {batchError&&<p role="alert">{batchError}</p>}
 <div className="actions"><button type="button" disabled={busy} className="secondary" onClick={()=>{dialog.current?.close();editBatch(-1)}}>Cancel</button>
 <button disabled={busy}>Save and select batch</button></div>
 </form></dialog>}
 <div className="purchase entryWork buyWork"><section className="purchaseHeader"><h3>{existing?'Edit purchase':'Purchase Details'}</h3>
 <div className="actions tabs" role="group" aria-label="Purchase entry type">{(Object.keys(labels) as Kind[]).map(k=><button key={k} disabled={!!existing||busy||review} aria-pressed={kind===k} className={kind===k?'':'secondary'} onClick={()=>{if(k!==kind){chooseMatch(false);reset(k);warn('')}}}>{labels[k]}</button>)}</div>
 {kind==='Bill'?<div className="receiptChoice"><label className="checkline"><input type="checkbox" name="matchReceipt" checked={matchReceipt} disabled={!!existing||busy||review} onChange={e=>{
  if(rows.some(r=>r.product||r.query||r.amount||r.quantity)&&!window.confirm('Changing the receipt option clears the current items. Continue?'))return
  setMatchReceipt(e.target.checked);update([empty()]);close();warn('')
 }}/>Match existing goods receipt</label>
 <small>{matchReceipt?'Stock already received. Only the supplier balance changes.':'Direct bill · Adds stock and updates the supplier balance.'}</small></div>:<p>{hints[kind]}</p>}
 {category&&<p>{category} items only. Supplier balances, payments and document history cover all categories.</p>}
 </section>

 <form className="purchase-form" onSubmit={async e=>{
  e.preventDefault()
  if(blocked)return
  if(kind!=='Payment'&&rows.some(r=>!direct(r)&&!groups.get(r.product)?.some(o=>o.id===r.key)))return warn('Select an available product and batch for every line.')
  if(chargeError)return
  if(!valid)return warn('Use up to two decimal places for rupee amounts.')
  if(duplicate?.exact)return warn('Open the existing supplier bill or change the invoice number.')
  if(kind==='Bill'&&paymentError)return warn(paymentError)
  if(ref.trim().length>60)return warn('Use a reference of up to 60 characters.')
  if(!ref.trim()||kind==='Return'&&!note.trim())return warn('Enter a reference and any required reason.')
  if(new Set(rows.map(r=>r.key)).size!==rows.length)return warn('Combine duplicate lines before posting.')
  if(linkedSource&&rows.some(r=>Number(r.quantity)>source(r)!.left/1000))return warn('Quantity exceeds the remaining amount.')
  warn('')
  if(!review){show(true);return}
  const payload=rows.map((r,i)=>({source:linkedSource?r.key:null,...(direct(r)?{lot:null,unbatched:r.product}:{lot:receiving?r.key:source(r)?.lot??null}),quantity:kind==='Payment'?'0':r.quantity,amount:priced?(Number(priced.lines[i])/100).toFixed(2):hasMoney(r)?r.amount:'0'}))
  if(await send('purchase',{...(kind==='Bill'&&receiving?{directBill:true}:{}),...(adjustments?{adjustments:{...adjustments,payment}}:{}),kind,party,period,date,ref,note,request:existing?.request||request,lines:payload,...(existing?{previous:existing.fingerprint}:{})})){
   if(existing)done!();else reset(kind)
  }
  else show(false)
 }}>
 {!review&&draft.banner}
 <EntryKeys buy busy={busy} review={review} edit={()=>show(false)}
 fresh={existing?undefined:()=>{if(!draft.clear())return;reset(kind);warn('');chooseMatch(false)}}
 step={!canLookup?undefined:delta=>{
  const refs=[...new Set([...impact.filter(x=>x.kind===kind).map(x=>x.ref),...(v.originals||[]).filter(o=>o.type===(kind==='Bill'?'PV':'DR')).map(o=>o.ref)])].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  const at=refs.indexOf(query)
  reference(refs[Math.max(0,(at<0?refs.length:at)+delta)]||'')
  chooseMatch(false);warn(refs.length?'':'No previous entries for this type.')
  document.getElementsByName('reference')[0]?.focus()
 }}/>
 <fieldset disabled={review||busy}>
 <div className="entryGrid purchaseDates"><label>{kind==='Receipt'?'DC number':kind==='Bill'?'Supplier invoice number':kind==='Return'?'Return reference':'Payment reference'}<input name="reference" required readOnly={!!existing} maxLength={180} value={ref} onChange={e=>{reference(e.target.value);chooseMatch(false);warn('')}}
 onKeyDown={e=>{if(canLookup&&candidates.length&&(e.key==='Enter'||e.key==='Tab'&&!e.shiftKey)){e.preventDefault();lookup()}}}/>
 {canLookup&&<small>Enter a saved bill or DC number and press Enter.</small>}</label>
 <label>Purchase Date<input name="docDate" type="date" min={min} max={max} value={date} required onChange={e=>day(e.target.value)}/></label>
 {canLookup&&query&&<button type="button" className="secondary openPrevious" onClick={lookup}>Open previous entry</button>}</div>
 {choosing&&<article><h3>Choose a purchase</h3>{candidates.map((c,i)=><button type="button" className="secondary" key={i} onClick={()=>openEntry(c.key)}>{c.label}</button>)}</article>}
 {supplierCard(previousBalance)}<article><h3>{kind==='Payment'?'Payment Details':'Invoice Items'}</h3>
 {kind==='Bill'&&!review&&<div className="marginTools">
  <label>Target margin %<input type="number" name="targetMargin" min="0" max="99.99" step="0.01" value={margin} onChange={e=>setMargin(e.target.value)}/></label>
  <small>Suggested retail prices use the adjusted purchase cost, including discounts, charges and rounding. Select a suggestion to use it.</small>
 </div>}
 {blocked&&<p className="warn">{receiving?'Add your first product here.':'No eligible lines. Start with a goods receipt.'}</p>}
 {blocked&&receiving&&addProduct(0)}
 <fieldset disabled={blocked}>
 {rows.map((r,i)=>{
  const suggestion=suggestRate(priced?.lines[i],r.quantity,margin)
  const product=products.find(p=>p.id===r.product)
  const batches=groups.get(r.product)||[]
  const key=r.query.trim().toLowerCase()
  const chosenBatch=batches.find(o=>o.id===r.key)?.lot
  const inactive=(allBatches.get(r.product)||[]).filter(b=>!batches.some(o=>o.lot.id===b.id))
  const matches=open===i?products.filter(p=>[p.name,p.sku,p.barcode].some(value=>value.toLowerCase().includes(key))||(allBatches.get(p.id)||[]).some(o=>o.number.toLowerCase().includes(key))):[]
  const choose=(id:number)=>{
   const choices=groups.get(id)!
   const first=receiving?choices.find(o=>plainStock(o.lot))?.id??(!choices.length?-id:0):choices.length===1?choices[0].id:0
   change(i,{...empty(),product:id,key:first,rate:kind==='Bill'?purchaseRate(products.find(p=>p.id===id)!):''})
   close()
   queueMicrotask(()=>document.getElementsByName((first?'qty':'source')+i)[0]?.focus())
  }
  return <div className="buyline" key={i}>
 {kind!=='Payment'&&<>
 <div className="nameLookup"><label>Product<input name={'purchaseProduct'+i} required autoComplete="off" placeholder="Name, SKU or batch" role="combobox" aria-autocomplete="list"
 aria-expanded={!!matches.length} aria-controls={matches.length?'buyResults'+i:undefined} aria-activedescendant={matches[cursor]?'buyOption'+matches[cursor].id:undefined}
 value={product?.name||r.query} onFocus={e=>{expand(i);highlight(-1);e.target.select()}} onClick={()=>expand(i)} onBlur={close}
 onChange={e=>{change(i,{...empty(),query:e.target.value});expand(i);highlight(-1)}}
 onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key==='Enter'){
   e.preventDefault()
   const hit=matches[cursor]||(matches.length===1?matches[0]:undefined)
   if(hit)choose(hit.id);else expand(i)
   return
  }
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault();expand(i)
  if(!matches.length)return
  const next=e.key==='ArrowDown'?(cursor+1)%matches.length:cursor<=0?matches.length-1:cursor-1
  highlight(next);document.getElementById('buyOption'+matches[next].id)?.scrollIntoView?.({block:'nearest'})
 }}/></label>
 {open===i&&<div className="nameResults stockResults" id={'buyResults'+i} role="listbox" aria-label="Purchase products">
 {matches.map((p,j)=><div role="option" key={p.id} id={'buyOption'+p.id} aria-selected={cursor===j} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(p.id)}>
 <strong>{p.name}</strong><span>{p.sku} · {groups.get(p.id)!.length} {receiving?'batches':'source lines'} · GST {rates.get(p.id)?rates.get(p.id)+'%':'not set'}</span></div>)}
 {!matches.length&&<div role="status">No matching products.</div>}</div>}
 </div>
 {receiving&&!blocked&&addProduct(i)}
 <label className="purchaseBatch">Batch number<select name={'source'+i} required value={r.key||''} onChange={e=>change(i,{key:+e.target.value,...(receiving?{}:{quantity:'',amount:'',rate:kind==='Bill'?unitRate(r):''})})}>
 <option value="">{product?'Select batch':'Choose product first'}</option>{receiving&&product&&!batches.some(o=>plainStock(o.lot))&&<option value={-product.id}>No batch</option>}{batches.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}{inactive.map(b=><option key={'inactive'+b.id} disabled value={'inactive'+b.id}>{lotLabel(b)} · {b.number.startsWith('[CHECK]')?'Check dates':'No eligible source'}</option>)}</select></label>
 {receiving&&product&&<button type="button" id={'newBatch'+i} className="secondary newBatchButton"  onClick={()=>{reportBatch('');editBatch(i)}}><Plus size={16}/>New batch</button>}
 {product&&!batches.length&&kind==='Bill'&&matchReceipt&&<small>No unbilled receipt for this supplier and product.</small>}
 {product&&r.key!==0&&<label>{(chosenBatch?.balance||0)<0?'Shortage':'On hand'}<input readOnly name={'onHand'+i} value={Math.abs(chosenBatch?.balance||0)+' '+product.unit}/></label>}
 <label>Mfg<input name={'purchaseMade'+i} readOnly value={chosenBatch?.made.split('-').reverse().join('-')||''}/></label>
 <label>Exp<input name={'purchaseExpiry'+i} readOnly value={chosenBatch?.expiry.split('-').reverse().join('-')||''}/></label>
 <label>GST %<input name={'purchaseGst'+i} readOnly value={rates.get(r.product)||''} placeholder={product?'Not set':'—'}/></label>
 <label>Quantity<input name={'qty'+i} type="number" required step="0.001" min="0.001" max="999999999.999" value={r.quantity} onChange={e=>change(i,{quantity:e.target.value})}/></label></>}
 {kind==='Bill'&&<div className="buyRateField"><label>Buy rate ₹<input name={'purchaseRate'+i} type="number" step="0.000001" min="0.000001" value={unitRate(r)} onFocus={e=>e.target.select()} onChange={e=>change(i,{rate:e.target.value})}/></label><PreviousRate price={historyRates.get(r.product)}/></div>}
 {kind==='Bill'&&<div className="sellingField"><label>Sell rate ₹<input name={'sellingRate'+i} type="number" min="0.001" max="999999999.999" step="0.001" title="Optional retail selling rate. Leave blank to keep the current rate." placeholder={product?.sell?String(product.sell/1000):''} value={r.selling} onFocus={e=>e.target.select()} onChange={e=>change(i,{selling:e.target.value})}/></label>
 {suggestion&&!review&&<button type="button" className="useRate" title="Apply suggested selling rate" onClick={()=>change(i,{selling:suggestion})}>Use ₹{suggestion}</button>}</div>}
 {hasMoney(r)&&<label>{kind==='Bill'?'Total ₹':kind==='Payment'?'Paid (₹)':'Credit (₹)'}<input name={'amount'+i} type="number" required min={kind==='Return'?'0':'0.01'} max="9999999999.99" step="0.01" value={r.amount} onChange={e=>change(i,{amount:e.target.value})}/></label>}
 {kind==='Bill'&&<label>Discount ₹<input name={'itemDiscount'+i} type="number" min="0" step="0.01" required value={r.discount??'0'} onFocus={e=>e.target.select()} onChange={e=>change(i,{discount:e.target.value})}/></label>}
 {rows.length>1&&<button type="button" className="secondary" aria-label={'Remove line '+(i+1)} onClick={()=>update(rows.filter((_,j)=>i!==j))}><Trash2 size={15}/></button>}
 {receiving&&lots.some(b=>b.product===r.product&&b.balance<0&&b.id!==r.key)&&<small className="warn">Another batch has a shortage. After posting, use Inventory → Batch shortages to match it.</small>}</div>})}
 {kind!=='Payment'&&rows.length<(receiving?100:Math.min(100,options.length))&&<button type="button" data-add className="secondary" onClick={()=>{update([...rows,empty()]);requestAnimationFrame(()=>document.getElementsByName('purchaseProduct'+rows.length)[0]?.focus())}}><Plus size={16}/>Add line <span aria-hidden="true">Ctrl+Enter</span></button>}
 </fieldset></article>{review&&kind!=='Payment'&&<article><h3>Purchase Items</h3>
 <div className="stocktable"><table className="entryLines n4 n5 n6"><thead><tr><th>Product</th><th>Batch</th><th>GST %</th><th>Quantity</th><th>Effective rate</th><th>Amount</th></tr></thead>
 <tbody>{rows.map((r,i)=><tr key={i}><td>{products.find(p=>p.id===r.product)?.name}</td><td>{direct(r)?'No batch':groups.get(r.product)?.find(o=>o.id===r.key)?.label}</td><td>{rates.get(r.product)||'Not set'}</td><td>{r.quantity||'—'}</td><td>{hasMoney(r)&&+r.quantity>0&&valid?'₹'+((priced?Number(priced.lines[i])/100:+r.amount)/+r.quantity).toFixed(3):'—'}</td><td>{hasMoney(r)&&valid?money(priced?.lines[i]??paise(r.amount)):'—'}</td></tr>)}
 {!rows.some(r=>r.key)&&<tr><td colSpan={6}>Select a product and batch to begin.</td></tr>}</tbody></table></div></article>}
 {kind==='Bill'&&<article className="adjustments settlementLine">
 {(['hamali','freight','otherCharges','discount'] as const).map((k,i)=><label key={k}>{['Hamali','Freight','Other charges','Bill discount'][i]} ₹<input name={k} type="number" required min="0" step="0.01" value={fees[k]} onFocus={e=>e.target.select()} onChange={e=>setFees({...fees,[k]:e.target.value})}/></label>)}
 <label className="checkline"><input name="round" type="checkbox" checked={fees.round} onChange={e=>setFees({...fees,round:e.target.checked})}/>Round to ₹1</label>
 {methods.map((k,i)=><div className="method" key={k}>
 <label><input type="checkbox" name={'use_'+k} checked={enabled[k]} onChange={()=>{warn('');toggleMethod(k)}}/>{['Cash','UPI','Card','Credit'][i]} ₹</label>
 <input type="number" name={k} aria-label={k+' amount'} disabled={!enabled[k]} value={enabled[k]?values[k]:''} min="0" step="0.01" onFocus={e=>e.target.select()} onChange={e=>{warn('');changeAmount(k,e.target.value)}}/>
 </div>)}
 </article>}
 <article className="entryNote">
 <label>{kind==='Return'?'Return reason':'Note (optional)'}<input name="note" required={kind==='Return'} maxLength={160} value={note} onChange={e=>reason(e.target.value)}/></label>
 </article></fieldset>
 {kind==='Bill'&&receiving&&!existing&&pending.some(l=>rows.some(r=>r.key&&r.key===l.lot))&&<p className="warn">Pending receipt for this batch. If these goods already arrived, select Match existing goods receipt to avoid counting them twice.</p>}
 {kind==='Bill'&&priced&&<div className="purchaseBreakdown">
 <span>Round-off {money(priced.rounding)}</span><span>Paid {money(paid)}</span>
 {paymentError?<strong role="alert">{paymentError}</strong>:<><strong>Unpaid {money(outstanding)}</strong><span>{after<0n?'Supplier credit':'Shop owes'} after posting {money(after<0n?-after:after)}</span></>}
 </div>}
 {futureDate(date)&&<p className="billCaution" role="alert">The entry date {date.split('-').reverse().join('-')} is in the future. Check the date before confirming.</p>}
 {duplicate&&<p className="billCaution" role="alert">{duplicate.exact?'Supplier bill '+duplicate.ref+' already exists this year. Open it or change the reference.':'Possible duplicate of supplier bill '+duplicate.ref+'. Check the reference and items before confirming.'}</p>}
 {chargeError&&<p role="alert">{chargeError}</p>}
 {problem&&<p role="alert">{problem}</p>}
 {review&&<section className="posting">{kind==='Bill'&&rows.some(r=>r.selling)&&<p>Entered selling rates update retail prices when confirmed. Newer bills keep their prices.</p>}{kind==='Bill'&&rows.some(r=>r.rate)&&<p>Confirming updates product purchase rates from the latest bill.</p>}<b>{labels[kind]} · {ref} · {money(total)}</b><p>{receiving?(existing?'Stock adjusts by the difference':'Stock increases'):kind==='Return'?'Stock decreases':'Stock stays unchanged'} · {after<0n?'Supplier credit':'Shop owes'} after posting {money(after<0n?-after:after)}</p>{existing?'Confirm to update this entry.':null}</section>}
 <div className="actions">{valid&&!chargeError&&kind!=='Receipt'&&<h3 className="purchaseTotal">Total {money(total)}</h3>}{review&&<button disabled={busy} type="button" className="secondary" onClick={()=>show(false)}>Edit entry</button>}<button data-submit disabled={busy||blocked}>{existing?(review?'Confirm changes':'Review changes'):(review?'Confirm posting':'Review entry')}</button></div>
 </form></div>
 <article className="counts purchaseCounts"><section>Net opening<b>{money(initial)}</b></section><section>Unbilled DC lines<b>{pending.length}</b></section><section>{due<0n?'Supplier credit':'Shop owes'}<b>{money(due<0n?-due:due)}</b></section></article>

 <details className="buyHistory"><summary>Pending bills and supplier activity</summary><article className="stocktable"><h3>Pending purchase bills</h3>
 {!pending.length?<p>No unbilled quantities for this supplier.</p>:<table className="n3 n4"><thead><tr><th>DC</th><th>Batch</th><th>Received</th><th>Unbilled</th></tr></thead><tbody>{pending.map(l=><tr key={l.id}><td>{l.doc.ref}</td><td>{lotName(l.lot)}</td><td>{l.quantity/1000}</td><td>{l.left/1000}</td></tr>)}</tbody></table>}</article>
 <article className="stocktable"><h3>Supplier activity</h3><input aria-label="Search supplier activity" placeholder="Search type, reference or date" value={filter} onChange={e=>search(e.target.value)}/>
 {impact.slice().reverse().filter(d=>(d.kind+' '+d.ref+' '+dateText(d.date)).toLowerCase().includes(filter.toLowerCase())).map(d=><details key={d.id}><summary>{showDate(d.date)} · {d.kind} · {d.ref} · {money(d.value)}</summary>
 {d.adjustments?.payment&&<p>Paid {money(BigInt(d.adjustments.payment.cash+d.adjustments.payment.upi+d.adjustments.payment.card))} · Credit at purchase {money(BigInt(d.adjustments.payment.credit))}</p>}
 <p>{d.note}</p>{lines.filter(l=>l.document===d.id).map(l=>{
 const linked=lines.find(x=>x.id===l.source)
 return <p key={l.id}>{l.lot?lotName(l.lot)+' × '+l.quantity/1000:'Payment'} · {money(BigInt(l.amount))} {linked?' · From '+docs.get(linked.document)?.ref:v.sourceRefs?.[l.source!]?' · From '+v.sourceRefs[l.source!]:''}</p>
 })}</details>)}</article></details></>
}
