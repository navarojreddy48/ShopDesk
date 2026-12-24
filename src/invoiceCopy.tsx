import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {showDate} from '../shared/dates'
import {issues} from '../shared/invoiceChecks'
import {account as settle} from '../shared/settlement'
import type {View} from '../shared/types'
import {invoiceTitle,isExempt,lineCharge,partRate,taxSummary} from '../shared/invoiceFormat'
import {placeText,stateText} from '../shared/states'
import {amountInWords} from '../shared/words'
import {printedDetails} from '../shared/stockFlow'
import {rupees as fmt,type Draft,type Invoice} from '../shared/sales'
import {Office,receiptLength,sendBill} from './office'
import {Output} from './output'
export const series={FR:'Fertilizer retail',FW:'Fertilizer wholesale',PR:'Pesticide retail',PW:'Pesticide wholesale',SR:'Seed retail',SW:'Seed wholesale',OR:'Other retail',OW:'Other wholesale'}
const teLabels:Record<string,string>={Gross:'మొత్తం',Hamali:'హమాలి',Freight:'రవాణా','Other charges':'ఇతర ఖర్చులు',Discount:'తగ్గింపు','Net before tax':'పన్ను ముందు విలువ','Round-off':'సవరణ',Total:'చెల్లించవలసిన మొత్తం',Cash:'నగదు',Card:'కార్డు','Due at sale':'అమ్మకం సమయంలో బాకీ','Taxable value':'పన్ను విలువ','Exempt value':'పన్ను లేని విలువ','Balance now':'ప్రస్తుత బాకీ','Part paid':'కొంత చెల్లించారు',Paid:'చెల్లించారు',Unpaid:'బాకీ',Cancelled:'రద్దు',Returned:'వాపసు','Part returned':'పాక్షిక వాపసు'}
export function Totals({r,d,te=false}:{te?:boolean,r:Invoice['result'],d:Draft}){
 return <div className="invoiceTotals">{Object.entries({'Gross':r.gross,...(Number(d.hamali)?{'Hamali':Math.round(Number(d.hamali)*100)}:{}),...(Number(d.freight)?{'Freight':Math.round(Number(d.freight)*100)}:{}),...(Number(d.otherCharges)?{'Other charges':Math.round(Number(d.otherCharges)*100)}:{}),'Discount':-r.discount,'Net before tax':r.base,'CGST':r.cg,'SGST':r.sg,'IGST':r.ig,'Round-off':r.rounding,'Total':r.total,'Cash':r.cash,'UPI':r.upi,'Card':r.card,'Due at sale':r.due}).map(([k,v])=><div key={k} className={k==="Total"?"billGrand":v===0?"billZero":undefined}><span>{te?teLabels[k]||k:k}</span><b>{fmt(v||0)}</b></div>)}</div>
}
// Printed bills leave out amounts that are zero or repeat another row, and keep taxed and exempt values apart.
function BillTotals({s,net,te}:{s:Invoice,net:number,te:boolean}){
 const d=s.draft,r=s.result,paise=(x?:string)=>Math.round(Number(x||0)*100)
 const exempt=r.lines.reduce((n,l,i)=>isExempt(s,i)?n+l.base:n,0),taxed=r.lines.some((_,i)=>!isExempt(s,i))
 const adjusted=[paise(d.hamali),paise(d.freight),paise(d.otherCharges),r.discount].some(Boolean)
 const rows:[string,number,boolean][]=[['Gross',adjusted?r.gross:0,false],['Hamali',paise(d.hamali),false],['Freight',paise(d.freight),false],['Other charges',paise(d.otherCharges),false],['Discount',-r.discount,false],
  ['Taxable value',r.base-exempt,taxed],['Exempt value',taxed?exempt:0,false],['CGST',r.cg,taxed&&d.tax==='Local'],['SGST',r.sg,taxed&&d.tax==='Local'],['IGST',r.ig,taxed&&d.tax==='Interstate'],['Round-off',r.rounding,false],['Total',r.total,true],
  ['Cash',r.cash,false],['UPI',r.upi,false],['Card',r.card,false],['Due at sale',r.due,false],...(net!==r.due?[['Balance now',net,true]] as [string,number,boolean][]:[])]
 return <div className="invoiceTotals">{rows.filter(([,v,always])=>v||always).map(([k,v])=><div key={k} className={k==='Total'?'billGrand':undefined}><span>{te?teLabels[k]||k:k}</span><b>{fmt(v||0)}</b></div>)}</div>
}
const copies={original:['Original for recipient'],duplicate:['Duplicate for transporter'],triplicate:['Triplicate for supplier'],both:['Original for recipient','Duplicate for transporter'],three:['Original for recipient','Duplicate for transporter','Triplicate for supplier']}
type Copies=keyof typeof copies
// The closest of the tight steps in style.css.
const closest=4
// Page rules that depend on the bill: the length of a receipt, and the bill number under every other page.
function usePageRules(paper:string,number:string,single:boolean){
 const sheet=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{
  if(!sheet.current||typeof CSSStyleSheet==='undefined'||!document.adoptedStyleSheets)return
  const css=new CSSStyleSheet()
  const fit=()=>{
   // A receipt is one long strip, so its page is made as tall as the bill. A fixed page would cut items apart.
   const tall=Math.max(...[...sheet.current!.querySelectorAll<HTMLElement>('.billBody')].map(x=>x.offsetHeight))
   css.replaceSync(paper==='80'?'@media print{@page receipt{size:80mm '+receiptLength(tall)+'mm;margin:4mm}}':
    paper==='Half'?'':'@media print{@page{@bottom-right{vertical-align:top;padding-top:1.5mm;font:8pt Arial;content:'+JSON.stringify(number)+(single?'" · Page " counter(page) " of " counter(pages)':'')+'}}}')
  }
  document.adoptedStyleSheets=[...document.adoptedStyleSheets,css]
  const watch=new ResizeObserver(fit)
  sheet.current.querySelectorAll('.billBody').forEach(x=>watch.observe(x))
  fit()
  return ()=>{watch.disconnect();document.adoptedStyleSheets=document.adoptedStyleSheets.filter(x=>x!==css)}
 })
 return sheet
}
const today=()=>{const n=new Date();return [n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),String(n.getDate()).padStart(2,'0')].join('-')}
type Bill={s:Invoice,status:string,net:number,events:string[]}
function BillPage({bill:{s,status,net,events},name,te,small,account,footer,next,tight=0}:{tight?:number,bill:Bill,name:string,te:boolean,small:boolean,account:string,footer:string,next?:boolean}){
 const office=useContext(Office),prefs=office.invoice,bank=office.details,contacts=office.contacts||[]
 const shared=s.result.lines.reduce((n,l)=>n+l.share,0)
 const d=s.draft,t=(en:string,tel:string)=>te?tel:en
 const local=d.tax==='Local',taxed=d.lines.some((_,i)=>!isExempt(s,i)),mixed=taxed&&d.lines.some((_,i)=>isExempt(s,i)),charged=d.lines.some((_,i)=>lineCharge(s,i)!==0),reduced=s.result.lines.some(l=>l.cut+l.share>0)
 const extra=reduced?charged?t('Discount / charges','తగ్గింపు / ఖర్చులు'):t('Discount','తగ్గింపు'):charged?t('Charges','ఖర్చులు'):''
 // The note names only what this bill has.
 const named=([[shared,'bill discount of '+fmt(shared),'బిల్లు తగ్గింపు'],[Number(d.freight),'freight','రవాణా'],[Number(d.hamali),'hamali','హమాలి'],[Number(d.otherCharges),'other charges','ఇతర ఖర్చులు']] as [number,string,string][]).filter(x=>x[0]).map(x=>te?x[2]:x[1])
 const listed=te?named.join(', '):named.length>1?named.slice(0,-1).join(', ')+' and '+named.at(-1):named[0]||''
 const heads=[t('Product / HSN / Batch','వస్తువు / HSN / బ్యాచ్'),t('Qty','పరిమాణం'),t('Rate','ధర')+(taxed&&d.inclusive?t(' (incl. GST)',' (GST సహా)'):''),...(extra?[extra]:[]),...(taxed?[mixed?t('Value','విలువ'):t('Taxable','పన్ను విలువ'),local?'CGST / SGST':'IGST']:[]),t('Amount','మొత్తం')]
 const place=d.place&&t('Place of supply','సరఫరా స్థలం')+' '+placeText(d.place)
 return <div className={'billBody'+(next?' nextCopy':'')+(tight?' tight tight'+tight+(tight>3?' tight3':''):'')} data-bill={s.number} data-tight={tight}>
 <div className="billTitle"><h3>{invoiceTitle(s)}</h3>{status==='Cancelled'&&<strong className="billVoid">{t('CANCELLED · DO NOT PAY','రద్దు చేయబడింది · చెల్లించవద్దు')}</strong>}<span>{name}</span></div>
 <header className="billBrand">{prefs.logo&&<img alt="" src={prefs.logo}/>}<div><h2>{s.shop}</h2><p>{s.address}</p>{s.gstin&&<p>GSTIN {s.gstin}{stateText(s.gstin.slice(0,2))&&' · '+t('State','రాష్ట్రం')+' '+stateText(s.gstin.slice(0,2))}</p>}{(s.licence||contacts.length>0)&&<p>{[s.licence&&t('Licence no.','లైసెన్స్ నం.')+' '+s.licence,contacts.length&&t('Contact','ఫోన్')+': '+contacts.join(' | ')].filter(Boolean).join(' · ')}</p>}</div>
 <div><h3>{t('Invoice','బిల్లు')} {s.number}</h3><p>{showDate(d.date)} · {te?teLabels[status]||status:status}</p><p>{te?({F:'ఎరువులు',P:'పురుగుమందులు',S:'విత్తనాలు',O:'ఇతర'}[d.series[0]]||d.series)+' · '+(d.series.endsWith('W')?'టోకు':'చిల్లర'):series[d.series as keyof typeof series]} · {!taxed?(s.gstin?t('Exempt or nil-rated supply, no GST charged','పన్ను లేని సరఫరా, GST వసూలు చేయలేదు'):t('Non-GST','GST లేదు')):(local?'CGST + SGST':'IGST')+' '+(d.inclusive?t('inclusive','సహా'):t('exclusive','అదనం'))}</p></div></header>
 <div className="billBuyer">{events.length>0&&<p>{t('Status on','స్థితి')} {showDate(today())}: {te?teLabels[status]||status:status} · {events.length>3?t('latest ','')+events.slice(-3).join(', '):events.join(', ')}</p>}
 <b className="identity">{t('Bill to','కొనుగోలుదారు')} · {s.customer}</b><p>{[s.customerAddress,s.customerGST&&'GSTIN '+s.customerGST,place,taxed&&t('Reverse charge: No','రివర్స్ ఛార్జ్: లేదు')].filter(Boolean).join(' · ')}</p></div>
 <div className="saleScroll"><table className={taxed?'taxed':'untaxed'}><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {d.lines.map((l,i)=>{const x=s.details[i],r=s.result.lines[i],less=r.cut+r.share,more=lineCharge(s,i),free=isExempt(s,i)
 const detail=printedDetails(x),rate=partRate(s,i)
 const cells=[l.quantity+' '+x.unit,l.rate,...(!extra?[]:[!less&&!more?'':charged||r.share>0?<span className="billParts">{r.cut>0&&<span>{t('Item','వస్తువు')} −{fmt(r.cut)}</span>} {r.share>0&&<span>{t('Bill','బిల్లు')} −{fmt(r.share)}</span>} {more>0&&<span>+{fmt(more)}</span>}</span>:'−'+fmt(less)]),...(taxed?[fmt(r.base),free?t('Exempt','పన్ను లేదు'):local?<span>{rate} {fmt(r.cg)}<br/>{rate} {fmt(r.sg)}</span>:<span>{rate} {fmt(r.ig)}</span>]:[]),fmt(r.total)]
 return <tr key={i}><td><b>{x.name}</b><br/> {x.sku}{x.brand&&!x.name.toLowerCase().includes(x.brand.toLowerCase())&&' · '+x.brand} {x.hsn&&' · HSN '+x.hsn}{detail&&detail.split(' · ').map(x=><span className={/^(Mfg|Exp) /.test(x)?'oneLine':undefined} key={x}>{' · '+(te?x.replace(/^Mfg /,'తయారీ ').replace(/^Exp /,'గడువు '):x)}</span>)}</td>
 {cells.map((value,j)=><td key={j} data-label={heads[j+1]}>{value}</td>)}</tr>})}
 </tbody></table></div>
 <div className="billTail"><BillTotals s={s} net={net} te={te}/>
 <div className="billNotes"><p className="billWords">{amountInWords(s.result.total)}</p>
 {taxed&&!small&&<table className="hsnSummary"><thead><tr>{['HSN','GST',mixed?t('Value','విలువ'):t('Taxable','పన్ను విలువ'),...(local?['CGST','SGST']:['IGST']),t('Total tax','మొత్తం పన్ను')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {taxSummary(s).map(r=><tr key={r.hsn+r.rate}><td>{r.hsn}</td><td>{Number(r.rate)?r.rate+'%':t('Exempt','పన్ను లేదు')}</td><td>{fmt(r.base)}</td>{(local?[r.cg,r.sg,r.cg+r.sg]:[r.ig,r.ig]).map((x,j)=><td key={j}>{x?fmt(x):'—'}</td>)}</tr>)}</tbody></table>}
 {charged&&<p className="billCharges">{te?listed+' విలువ ప్రకారం పంచబడ్డాయి.':'The '+listed+(named.length>1?' are':' is')+' shared across items by value'+(taxed?' and GST is included at each item’s rate.':'.')}</p>}
 {prefs.bank&&account&&net>0&&<p className="billBank">{t('Bank','బ్యాంకు')} · {[bank?.bank,bank?.branch,'A/c '+account,bank?.ifsc&&'IFSC '+bank.ifsc].filter(Boolean).join(' · ')}</p>}
 {footer&&<div className="customNote">{footer}</div>}</div>
 <div className="billSign">{d.series[0]==='F'&&<p>{t('Purchaser’s signature','కొనుగోలుదారు సంతకం')}</p>} <p>{t('For','తరఫున')} {s.shop}<br/><br/>{t('Authorised signature','అధీకృత సంతకం')}</p></div></div>
 </div>
}
export type Quick={printer:string,done:(failed:boolean)=>void}
export function Copy({s,status,autoPrint,net,v,quick}:Omit<Bill,'events'>&{autoPrint?:boolean,v?:View,quick?:Quick}){
 const office=useContext(Office),prefs=office.invoice,retail=s.draft.series.endsWith('R')
 const [footer,change]=useState(''),[account,load]=useState('')
 const [chosen,setPaper]=useState<string>(prefs.paper==='Half'&&!retail?'A4':prefs.paper),[te,language]=useState(prefs.telugu),[mark,label]=useState<Copies>('original'),[other,share]=useState('')
 const [tall,flag]=useState<string[]>([])
 const [ready,settled]=useState(!prefs.bank||!window.bankAccount),sent=useRef(false)
 useEffect(()=>{if(prefs.bank)window.bankAccount?.().then(load).catch(()=>{}).finally(()=>settled(true))},[prefs.bank])
 // Prints once the bill has its bank details and has settled at the size that fits the page.
 useEffect(()=>{
  if(!quick||!ready||sent.current)return
  const wait=setTimeout(()=>{sent.current=true;sendBill(quick.printer).then(()=>quick.done(false),()=>quick.done(true))},150)
  return ()=>clearTimeout(wait)
 },[ready,tall,account])
 // A bill that is taller than half a sheet is set closer in steps, down to a size that is still easy to read.
 // One that is too tall even then is never cut. It prints on full A4 instead.
 const keyOf=(number:string,level:number)=>[number,level,te,footer,account,prefs.logo.length].join('|')
 const tightness=(x:Invoice)=>{let n=0;while(n<=closest&&tall.includes(keyOf(x.number,n)))n++;return n}
 const fits=(x:Invoice)=>tightness(x)<=closest
 const half=chosen==='Half'&&fits(s),paper=chosen==='Half'&&!half?'A4':chosen,small=paper==='80'
 const names=copies[mark],mate=half&&names.length===1?v?.sales?.find(x=>x.number===other):undefined
 const sheet=usePageRules(paper,s.number,names.length===1)
 useLayoutEffect(()=>{
  if(!half||!sheet.current)return
  const root=sheet.current
  const measure=()=>{
   for(const body of root.querySelectorAll<HTMLElement>('.slot>.billBody')){
    const slot=body.parentElement!,box=window.getComputedStyle(slot),room=slot.clientHeight-parseFloat(box.paddingTop)-parseFloat(box.paddingBottom)
    const key=keyOf(body.dataset.bill!,Number(body.dataset.tight))
    if(room>0&&body.offsetHeight>room)flag(old=>old.includes(key)?old:[...old,key])
   }
  }
  const watch='ResizeObserver' in window?new ResizeObserver(measure):undefined
  root.querySelectorAll('.billBody').forEach(x=>watch?.observe(x))
  measure()
  return ()=>watch?.disconnect()
 })
 const checks=issues(s),shared={te,small,account,footer}
 const entries=[...(v?.settlements||[]),...(v?.later||[])],eventsOf=(x:Invoice)=>entries.filter(e=>e.input.invoice===x.number).map(e=>e.number)
 const bill:Bill={s,status,net,events:eventsOf(s)},pages=names.map((name,i)=><BillPage key={name} bill={bill} name={name} next={!half&&i>0} tight={half?tightness(s):0} {...shared}/>)
 if(half){
  if(other==='lower')pages.unshift(<i key="empty"/>)
  else if(other==='shop'&&names.length===1&&mark!=='triplicate')pages.push(<BillPage key="shop" bill={bill} name={copies.triplicate[0]} tight={tightness(s)} {...shared}/>)
  else if(mate&&fits(mate)){const x=settle(mate,entries);pages.push(<BillPage key={mate.number} bill={{s:mate,status:x.status,net:x.net,events:eventsOf(mate)}} name={names[0]} tight={tightness(mate)} {...shared}/>)}
 }
 const sheets=half?Array.from({length:Math.ceil(pages.length/2)},(_,i)=>pages.slice(i*2,i*2+2)):[]
 const mates=half?(v?.sales||[]).filter(x=>x.number!==s.number&&x.draft.series.endsWith('R')).slice(0,30):[]
 return <article ref={sheet} className={'saleCopy billSheet '+(small?'thermal':paper==='A5'?'halfSheet':half?'halfPage':'')} lang={te?'te':'en'}>
 <div className="row">
 <label className="outputTools">Copy<select name="invoiceCopy" value={mark} onChange={e=>label(e.target.value as Copies)}><option value="original">Original</option><option value="duplicate">Duplicate</option><option value="triplicate">Triplicate</option><option value="both">Original + duplicate</option><option value="three">All three</option></select></label>
 <label className="outputTools">Language<select name="invoiceLanguage" value={te?'te':'en'} onChange={e=>language(e.target.value==='te')}><option value="en">English</option><option value="te">తెలుగు</option></select></label>
 {half&&<label className="outputTools">Other half of the sheet<select name="otherHalf" value={other} onChange={e=>share(e.target.value)}><option value="">Leave empty</option><option value="lower">Leave empty, print on the lower half</option>{names.length===1&&mark!=='triplicate'&&<option value="shop">Shop copy of this bill</option>}{names.length===1&&mates.map(x=><option key={x.number} value={x.number}>{x.number} · {x.customer}</option>)}</select></label>}
 <Output paper={chosen} half={retail} onPaper={setPaper} autoPrint={autoPrint} invoice title={s.number}/></div>
 {chosen==='Half'&&!half&&<p className="outputTools" role="status">This bill is too long for half a page, so it prints on full A4.</p>}
 {mate&&!fits(mate)&&<p className="outputTools" role="status">{mate.number} is too long for half a page. Print it separately.</p>}
 {(office.contacts||[]).length<2&&<p className="outputTools" role="status">Add both shop mobile numbers in Business so that they print on every bill.</p>}
 {checks.length>0&&<p className="outputTools" role="status">GST review · {checks.join(' · ')}</p>}
 {s.result.total>5000000&&<p className="outputTools" role="status">Goods worth more than ₹50,000. Check whether an e-way bill is needed before they are moved.</p>}
 <label className="outputTools">Optional printed footer<input name="receiptFooter" maxLength={140} value={footer} onChange={e=>change(e.target.value)}/></label>
 {half?sheets.map((pair,i)=><div className="a4Sheet" key={i}>{pair.map(x=><div className="slot" key={x.key}>{x}</div>)}</div>):pages}</article>
}
