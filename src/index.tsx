import {shopContacts} from '../shared/invoiceFormat'
import {dateText,showDate,showTime} from '../shared/dates'
import {displayBills} from '../shared/billing'
import {Legacy} from './legacy'
import {MigrationDesk} from './migration'
import {MasterDesk} from './master'
import {HistoryDesk} from './history'
import {shortcuts,buying} from '../shared/history'
import {Dashboard,PortalBrand,YearChoice} from './portal'
import {YearNotice,YearOpening} from './yearOpening'
import {Reports} from './reports'
import {CashBook} from './cash'
import {TaxDesk} from './tax'
import {ArrowLeft} from 'lucide-react'
import {SalesDesk} from './sales'
import {PurchaseDesk} from './purchases'
import {Directory} from './parties'
import {Catalogue,StockRoom,Summary} from './inventory'
import {Business,RecoveryPanel} from './recovery'
import {useEffect,useLayoutEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Sprout,ArrowRight,LockKeyhole} from 'lucide-react'
import type {View,Command} from '../shared/types'
import {ErrorBoundary} from './errorBoundary'
import {LockScreen,ClosedDay} from './lockScreen'
import {SafetyDesk} from './safety'
import {OfficialBilling} from './officialBilling'
import {Openings} from './openings'
import {Office,plainInvoice} from './office'
import {earlierChoices} from './invoiceSettings'
import './style.css'
const titles:Record<string,string>={'Account Master':'Account Master (Party Master)','Party Name Master':'Party Name Master (Farmer Details)',Inventory:'Inventory Management',Products:'Product Catalog',Reports:'Reports & Analytics',Backups:'Backup & Restore',Activity:'Activity Log',Customers:'Customer Management',Suppliers:'Supplier Management','View Sales':'Sales Transactions','View Purchases':'Purchase Transactions','Safety & settings':'Safety & Settings','Start official billing':'Official Billing','Opening balances':'Opening Balances'}
const Brand=()=> <div className="brand"><Sprout size={30}/>ShopDesk</div>
const Name=()=> <label>Username<input name="name" required pattern="[A-Za-z0-9._\-]{3,40}" title="3–40 letters, digits, dots, underscores or hyphens" placeholder="e.g. operator" autoComplete="off"/></label>
function Secret({login=false}){
 return <><label>{login?'Password':'New password'}<input name="password" required type="password" minLength={login?1:4} maxLength={128} autoComplete={login?'current-password':'new-password'} placeholder={login?'Enter password':'At least 4 characters'}/></label>
 {!login&&<label>Confirm password<input name="confirm" type="password" required autoComplete="new-password"/></label>}</>
}
const Shop=({value}:{value?:string})=><label>Shop name<input name="shop" defaultValue={value} required minLength={2} maxLength={80} placeholder="Your business name"/></label>
function App(){
 const [analysis,openAnalysis]=useState({index:0,month:''})
 const [ready,enter]=useState(false)
 const [v,set]=useState<View>(),[tab,go]=useState('Overview'),[error,fail]=useState(''),[msg,note]=useState(''),[busy,wait]=useState(false)
 const [locked,lock]=useState<{shop?:string,name?:string,error:string}>(),[closedDay,ask]=useState<{day:string,answer:(reason:string)=>void}>()
 async function send(cmd:Command,data?:unknown,quiet=false):Promise<boolean>{
  const silent=cmd==='status'||quiet
  if(!silent){fail('');note('');wait(true)}
  try{
   const r=await window.desk[cmd](data)
   // The open screen stays as it is behind the lock.
   if(r.view.locked){lock({shop:r.view.shop,name:r.view.me?.name,error:cmd==='unlock'&&r.error||''});return false}
   lock(undefined)
   if(r.needsReason){
    const day=r.needsReason,reason=await new Promise<string>(answer=>ask({day,answer}))
    ask(undefined)
    return reason?await send(cmd,{...data as object,closedReason:reason}):false
   }
   if(r.view.me&&r.view.masters?.details.some(x=>x.period)&&window.originalDocs){
    try{r.view.originals=v?.originals&&v.profile?.active===r.view.profile?.active&&cmd!=='restore'?v.originals:await window.originalDocs()}
    catch{r.view.originalError=true}
   }
   displayBills(r.view)
   set(r.view)
   if(!r.view.me){enter(false);go('Overview');note('')}
   if(r.error)fail(r.error)
   else if(!silent&&r.view.me)note(({master:'Master record saved',tax:'Purchase tax saved',cash:'Cash book updated',settle:'Entry recorded',sale:data&&typeof data==='object'&&'revision' in data?'Bill updated':'Sale posted',purchase:data&&typeof data==='object'&&'previous' in data?'Purchase entry updated':'Purchase entry posted',party:'Profile saved',opening:'Opening balance saved',openYear:'Year opening saved',product:'Product saved',lot:'Batch added',move:'Stock updated',business:'Business details saved',year:'Financial year selected',backup:'Encrypted backup verified',backupKey:'Backup password saved and verified',restore:'Snapshot restored',check:'Database integrity checks passed',scan:'Year inventory recorded',access:'Sign-in preference saved',password:'Password changed',preferences:'Settings saved',books:'Books lock saved',numbers:'Bill numbers confirmed',official:'Official billing started',eraseIds:'Full Aadhaar numbers erased',openings:'Opening balances saved'} as Record<string,string>)[cmd]||r.notice||'')
   return !r.error
  }catch{set(undefined);fail('Cannot reach the local workspace. Restart ShopDesk.');return false}
  finally{if(!silent)wait(false)}
 }
 useEffect(()=>{
  send('status')
  return window.onScreenLock?.(()=>{void send('status')})
 },[])
 // Print settings used to live in this window's own storage. Move them into the database once, so backups include them.
 useEffect(()=>{
  if(!v?.me||!v.profile||!v.preferences||v.preferences.invoice)return
  const old=earlierChoices(v.shop||'',v.profile.gstin)
  if(old)void send('preferences',{invoice:old},true)
 },[!!v?.me,!!v?.profile])
 useLayoutEffect(()=>{document.documentElement.scrollTop=0},[tab,ready])
 useEffect(()=>{
  if(!msg)return
  const timer=setTimeout(()=>note(''),5000)
  return ()=>clearTimeout(timer)
 },[msg])
 const form=(cmd:Command)=>async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault()
  const f=e.currentTarget,d:Record<string,unknown>=Object.fromEntries(new FormData(f))
  if('confirm' in d&&d.confirm!==d.password){note('');fail('The passwords do not match.');return}
  delete d.confirm

  if(await send(cmd,d))f.reset()
 }
 const alert=error?<p role="alert">{error}</p>:msg?<p role="status">{msg}</p>:null
 const page=()=>{
 if(!v)return <main className="loading">{alert||'Opening local workspace…'}</main>
 const me=v.me
 if(!me)return <div className="welcome portal">
  <main><div className="entry"><PortalBrand shop={v.shop}/>{!v.preview&&<form onSubmit={form(v.first?'setup':'login')} key={String(v.first)}><small>{v.first?'FIRST TIME SETUP':'LOCAL SIGN-IN'}</small><h2>{v.first?'Create your workspace':'Welcome back'}</h2>
   <p>{v.first?'Set up your owner account on this computer.':'Sign in with your local account.'}</p>
   {v.first&&<Shop/>}<Name/><Secret login={!v.first}/>{alert}
   <button disabled={busy}>{v.first?'Create workspace':'Sign in'}<ArrowRight size={18}/></button>
   <footer><LockKeyhole size={15}/>Stored locally · No cloud connection</footer></form>}{v.preview&&alert}{v.first&&<RecoveryPanel v={v} send={send} busy={busy}/>}</div></main>
 </div>
 if(!ready||!v.profile?.active)return <><YearChoice v={v} busy={busy} logout={()=>send('logout')} choose={async y=>{
  if(v.profile?.active===y||await send('year',{start:y})){enter(true);note('');fail('')}
 }}/>{alert}</>
 if(tab==='Overview')return <Dashboard v={v} open={(i,month)=>{openAnalysis({index:i+5,month});go('Reports');note('');fail('')}} change={()=>enter(false)} logout={()=>send('logout')} lock={()=>send('lock')} go={n=>{openAnalysis({index:0,month:''});go(n);note('');fail('')}}/>
 return <div className={'layout portalDesk '+(buying.includes(tab)||tab==='Purchases'?'buyDesk':'')}>
 <main data-module={tab}>
 {v.originalError&&<p role="alert">Original transaction history unavailable. Check the archive.</p>}
 <div className="pageTitle"><button className="secondary" aria-label="Back to dashboard" title="Back to dashboard" onClick={()=>{if(v.preview)send('cancel');go('Overview');note('');fail('')}}><ArrowLeft size={16}/>Back</button><h2>{titles[tab]||tab.replace(/ Sale (Retail|Wholesale)$/, ' Sale ($1)')}</h2>{tab.endsWith('Wholesale')&&<b>Wholesale</b>}</div>{alert}
 {(tab==='Master Entry'||tab.endsWith(' Master'))&&<MasterDesk key={tab} tab={tab} v={v} busy={busy} send={send}/>}
 {(tab==='Customers'||tab==='Suppliers')&&<Directory key={tab} supplier={tab==='Suppliers'} v={v} send={send} busy={busy}/>}
 {tab==='Cash book'&&<CashBook v={v} busy={busy} send={send}/>}
 {tab==='GST reports'&&<TaxDesk v={v} busy={busy} send={send}/>}
 {tab==='Reports'&&<Reports v={v} initial={analysis.index} initialMonth={analysis.month}/>}
 {tab==='View Purchases'&&<HistoryDesk purchase v={v}/>}
 {(tab==='Purchases'||buying.includes(tab))&&<PurchaseDesk saveError={error} key={tab} category={buying.includes(tab)?tab.split(' ')[0]:undefined} v={v} send={send} busy={busy}/>}
 {(shortcuts[tab]||['Point of sale','Invoices','View Sales','Sales Return'].includes(tab))&&<SalesDesk initial={shortcuts[tab]} returns={tab==='Sales Return'} key={tab} v={v} send={send} busy={busy} history={['Invoices','View Sales','Sales Return'].includes(tab)}/>}
 {tab==='Products'&&<Catalogue v={v} send={send} busy={busy}/>}
 {tab==='Inventory'&&<StockRoom v={v} send={send} busy={busy}/>}
 {tab==='Legacy records'&&<Legacy year={v.profile.active}/>}
 {tab==='Migration preview'&&<MigrationDesk year={v.profile.active}/>}
 {tab==='Year opening'&&<YearOpening v={v} busy={busy} send={send}/>}
 {v.nextStarted&&tab!=='Year opening'&&<YearNotice v={v} go={go}/>}
 {tab==='Business'&&<Business v={v} send={send} busy={busy}/>}
 {tab==='Safety & settings'&&<SafetyDesk v={v} send={send} busy={busy}/>}
 {tab==='Start official billing'&&<OfficialBilling v={v} send={send} busy={busy} go={n=>{go(n);note('');fail('')}}/>}
 {tab==='Opening balances'&&<Openings key={v.profile.active} v={v} send={send} busy={busy}/>}
 {tab==='Backups'&&<RecoveryPanel v={v} send={send} busy={busy}/>}
 {tab==='My password'&&<div className="splitEntry">
 <form className="panel" onSubmit={form('access')}>
 <h3>Startup password · {v.automatic?'Off':'On'}</h3>
 <p>{v.automatic?'ShopDesk opens directly at financial year selection. Anyone using this Windows account can access your records.':'Turning this off lets anyone using this Windows account open ShopDesk without signing in.'}</p>
 <p>Keep your owner password for restores and changing this setting. Backups use their own password, set under Backups.</p>
 <input type="hidden" name="mode" value={v.automatic?'require':'skip'}/>
 <label>Confirm owner password<input name="old" type="password" required maxLength={128} autoComplete="current-password"/></label>
 <button disabled={busy}>{v.automatic?'Enable password':'Disable password'}</button></form>
 <form className="panel" onSubmit={form('password')}><h3>Change your password</h3><p>Use at least 4 characters. Changing your password enables sign-in at startup.</p><label>Current password<input name="old" required type="password" autoComplete="current-password"/></label><Secret/><button disabled={busy}>Change password</button></form></div>}
 {tab==='Activity'&&<Activity events={v.events||[]}/>}
 </main></div>
 }
 return <Office.Provider value={{official:!!v?.preferences?.official,invoice:v?.preferences?.invoice||plainInvoice,contacts:shopContacts(v?.profile),details:v?.profile?.legacyProfile}}>{page()}
 {locked&&<LockScreen shop={locked.shop} name={locked.name} error={locked.error} busy={busy} unlock={password=>send('unlock',{password})} signOut={()=>send('logout')}/>}
 {closedDay&&!locked&&<ClosedDay day={closedDay.day} answer={closedDay.answer}/>}</Office.Provider>
}
createRoot(document.getElementById('root')!).render(<ErrorBoundary><App/></ErrorBoundary>)

function Activity({events}:{events:NonNullable<View['events']>}){
 const [query,set]=useState('')
 const filtered=events.filter(e=>[e.actor,e.action,dateText(new Date(e.time.replace(' ','T')+'Z').toLocaleDateString('en-CA'))].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 return <><div className="metrics"><section>Recent events<b>{events.length}</b></section><section>Actions<b>{new Set(events.map(e=>e.action)).size}</b></section><section>Matching events<b>{filtered.length}</b></section></div>
 <article className="stocktable"><h3>Activity History</h3><label>Search<input placeholder="Action, owner or date" value={query} onChange={e=>set(e.target.value)}/></label>
 <table><thead><tr><th>Time</th><th>Owner</th><th>Action</th></tr></thead><tbody>{filtered.map((e,i)=><tr key={i}><td>{showTime(e.time.replace(' ','T')+'Z')}</td><td>{e.actor}</td><td>{e.action.replace(/\b\d{4}-\d\d-\d\d\b/g,showDate)}</td></tr>)}</tbody></table>{!filtered.length&&<p>No matching events.</p>}</article></>
}
