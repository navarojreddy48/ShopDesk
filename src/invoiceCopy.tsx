import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {QRCodeSVG} from 'qrcode.react'
import {showDate} from '../shared/dates'
import {paymentUri,issues} from '../shared/invoiceChecks'
import {invoiceTitle,taxSummary} from '../shared/invoiceFormat'
import {placeText,stateText} from '../shared/states'
import {amountInWords} from '../shared/words'
import {printedDetails} from '../shared/stockFlow'
import {rupees as fmt,type Draft,type Invoice} from '../shared/sales'
import {Office,TrialLabel} from './office'
import {Output} from './output'
export const series={FR:'Fertilizer retail',FW:'Fertilizer wholesale',PR:'Pesticide retail',PW:'Pesticide wholesale',SR:'Seed retail',SW:'Seed wholesale',OR:'Other retail',OW:'Other wholesale'}
const teLabels:Record<string,string>={Gross:'మొత్తం',Hamali:'హమాలి',Freight:'రవాణా','Other charges':'ఇతర ఖర్చులు',Discount:'తగ్గింపు','Net before tax':'పన్ను ముందు విలువ','Round-off':'సవరణ',Total:'చెల్లించవలసిన మొత్తం',Cash:'నగదు',Card:'కార్డు','Due at sale':'అమ్మకం సమయంలో బాకీ',Paid:'చెల్లించారు',Unpaid:'బాకీ',Cancelled:'రద్దు',Returned:'వాపసు','Part returned':'పాక్షిక వాపసు'}
export function Totals({r,d,te=false}:{te?:boolean,r:Invoice['result'],d:Draft}){
 return <div className="invoiceTotals">{Object.entries({'Gross':r.gross,...(Number(d.hamali)?{'Hamali':Math.round(Number(d.hamali)*100)}:{}),...(Number(d.freight)?{'Freight':Math.round(Number(d.freight)*100)}:{}),...(Number(d.otherCharges)?{'Other charges':Math.round(Number(d.otherCharges)*100)}:{}),'Discount':-r.discount,'Net before tax':r.base,'CGST':r.cg,'SGST':r.sg,'IGST':r.ig,'Round-off':r.rounding,'Total':r.total,'Cash':r.cash,'UPI':r.upi,'Card':r.card,'Due at sale':r.due}).map(([k,v])=><div key={k} className={k==="Total"?"billGrand":v===0?"billZero":undefined}><span>{te?teLabels[k]||k:k}</span><b>{fmt(v||0)}</b></div>)}</div>
}
const copies={original:['Original for recipient'],duplicate:['Duplicate for transporter'],triplicate:['Triplicate for supplier'],both:['Original for recipient','Duplicate for transporter'],three:['Original for recipient','Duplicate for transporter','Triplicate for supplier']}
type Copies=keyof typeof copies
// A receipt is one long strip, so its page is made as tall as the bill. A fixed page would cut items apart.
function useReceiptLength(on:boolean){
 const sheet=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{
  if(!on||!sheet.current||!('adoptedStyleSheets' in document))return
  const css=new CSSStyleSheet()
  const fit=()=>{
   const tall=Math.max(...[...sheet.current!.querySelectorAll<HTMLElement>('.billBody')].map(x=>x.offsetHeight))
   css.replaceSync('@media print{@page receipt{size:80mm '+Math.max(100,Math.ceil(tall/96*25.4)+24)+'mm;margin:4mm}}')
  }
  document.adoptedStyleSheets=[...document.adoptedStyleSheets,css]
  const watch=new ResizeObserver(fit)
  sheet.current.querySelectorAll('.billBody').forEach(x=>watch.observe(x))
  fit()
  return ()=>{watch.disconnect();document.adoptedStyleSheets=document.adoptedStyleSheets.filter(x=>x!==css)}
 })
 return sheet
}
export function Copy({s,status,autoPrint,net}:{s:Invoice,status:string,net:number,autoPrint?:boolean}){
 const office=useContext(Office),prefs=office.invoice,bank=office.details
 const [footer,change]=useState(''),[account,load]=useState('')
 const [paper,setPaper]=useState<string>(prefs.paper),[te,language]=useState(prefs.telugu),[mark,label]=useState<Copies>('original')
 useEffect(()=>{if(prefs.bank)window.bankAccount?.().then(load).catch(()=>{})},[prefs.bank])
 const sheet=useReceiptLength(paper==='80')
 const d=s.draft,t=(en:string,tel:string)=>te?tel:en
 const qr=status==='Cancelled'||status==='Returned'?'':paymentUri(prefs.id,s.shop,net,s.number)
 const checks=issues(s),title=invoiceTitle(s),small=paper==='80',gst=d.tax!=='None',summary=taxSummary(s)
 const heads=[t('Product / HSN / Batch','వస్తువు / HSN / బ్యాచ్'),t('Qty','పరిమాణం'),t('Rate','ధర'),t('Discount','తగ్గింపు'),t('Taxable','పన్ను విలువ'),d.tax==='Local'?'CGST / SGST':d.tax==='None'?'GST':'IGST',t('Amount','మొత్తం')]
 const page=(name:string,i:number)=><div className={'billBody'+(i?' nextCopy':'')} key={name}>
 <div className="billTitle"><h3>{title}</h3>{i>0&&<TrialLabel/>}<span>{name}</span></div>
 <header className="billBrand">{prefs.logo&&<img alt="" src={prefs.logo}/>}<div><h2>{s.shop}</h2><p>{s.address}</p>{s.gstin&&<p>GSTIN {s.gstin}{stateText(s.gstin.slice(0,2))&&' · '+t('State','రాష్ట్రం')+' '+stateText(s.gstin.slice(0,2))}</p>}{s.licence&&<p>{t('Licence no.','లైసెన్స్ నం.')} {s.licence}</p>}</div>
 <div><h3>{t('Invoice','బిల్లు')} {s.number}</h3><p>{showDate(d.date)} · {te?teLabels[status]||status:status}</p></div></header>
 <p>{te?({F:'ఎరువులు',P:'పురుగుమందులు',S:'విత్తనాలు',O:'ఇతర'}[d.series[0]]||d.series)+' · '+(d.series.endsWith('W')?'టోకు':'చిల్లర'):series[d.series as keyof typeof series]} · {!gst?t('Non-GST','GST లేదు'):d.tax==='Local'?'CGST + SGST':'IGST'} {gst&&(d.inclusive?t('inclusive','సహా'):t('exclusive','అదనం'))}</p>
 <b className="identity">{t('Bill to','కొనుగోలుదారు')} · {s.customer}</b><p>{[s.customerAddress,s.customerGST&&'GSTIN '+s.customerGST,d.place&&t('Place of supply','సరఫరా స్థలం')+' '+placeText(d.place),gst&&t('Reverse charge: No','రివర్స్ ఛార్జ్: లేదు')].filter(Boolean).join(' · ')}</p>
 <div className="saleScroll"><table><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {d.lines.map((l,i)=>{const x=s.details[i],r=s.result.lines[i]
 const detail=printedDetails(x)
 return <tr key={i}><td><b>{x.name}</b><br/>{x.sku} {x.hsn&&' · HSN '+x.hsn}{detail&&detail.split(' · ').map(x=><span className={/^(Mfg|Exp) /.test(x)?'oneLine':undefined} key={x}>{' · '+(te?x.replace(/^Mfg /,'తయారీ ').replace(/^Exp /,'గడువు '):x)}</span>)}</td>
 {[l.quantity+' '+x.unit,l.rate,fmt(r.cut+r.share),fmt(r.base),<span>{l.gst}%<br/>{d.tax==='Local'?fmt(r.cg)+' / '+fmt(r.sg):fmt(r.ig)}</span>,fmt(r.total)].map((value,j)=><td key={j} data-label={heads[j+1]}>{value}</td>)}</tr>})}
 </tbody></table></div><Totals te={te} d={d} r={s.result}/>
 <p className="billWords">{amountInWords(s.result.total)}</p>
 {gst&&!small&&<table className="hsnSummary"><thead><tr>{['HSN','GST',t('Taxable','పన్ను విలువ'),...(d.tax==='Local'?['CGST','SGST']:['IGST']),t('Total tax','మొత్తం పన్ను')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {summary.map(r=><tr key={r.hsn+r.rate}><td>{r.hsn}</td><td>{r.rate}%</td><td>{fmt(r.base)}</td>{d.tax==='Local'?<><td>{fmt(r.cg)}</td><td>{fmt(r.sg)}</td></>:<td>{fmt(r.ig)}</td>}<td>{fmt(r.cg+r.sg+r.ig)}</td></tr>)}</tbody></table>}
 {prefs.bank&&account&&<p className="billBank">{t('Bank','బ్యాంకు')} · {[bank?.bank,bank?.branch,'A/c '+account,bank?.ifsc&&'IFSC '+bank.ifsc].filter(Boolean).join(' · ')}</p>}
 {footer&&<div className="customNote">{footer}</div>}
 <div className="billSign">{qr&&<><QRCodeSVG value={qr} level="M" marginSize={4} size={128}/><p>{t('Pay balance by UPI','UPI ద్వారా బాకీ చెల్లించండి')}<br/><b>{fmt(net)}</b><br/>{prefs.id}</p></>}
 <p>{t('For','తరఫున')} {s.shop}<br/><br/>{t('Authorised signature','అధీకృత సంతకం')}</p></div>
 </div>
 return <Office.Provider value={{...office,official:!!s.official}}><article ref={sheet} className={'saleCopy billSheet '+(small?'thermal':paper==='A5'?'halfSheet':'')} lang={te?'te':'en'}>
 <div className="row"><TrialLabel/>
 <label className="outputTools">Copy<select name="invoiceCopy" value={mark} onChange={e=>label(e.target.value as Copies)}><option value="original">Original</option><option value="duplicate">Duplicate</option><option value="triplicate">Triplicate</option><option value="both">Original + duplicate</option><option value="three">All three</option></select></label>
 <label className="outputTools">Language<select name="invoiceLanguage" value={te?'te':'en'} onChange={e=>language(e.target.value==='te')}><option value="en">English</option><option value="te">తెలుగు</option></select></label>
 <Output paper={paper} onPaper={setPaper} autoPrint={autoPrint} invoice title={s.number}/></div>
 {checks.length>0&&<p className="outputTools" role="status">GST review · {checks.join(' · ')}</p>}
 <label className="outputTools">Optional printed footer<input name="receiptFooter" maxLength={140} value={footer} onChange={e=>change(e.target.value)}/></label>
 {copies[mark].map(page)}</article></Office.Provider>
}
