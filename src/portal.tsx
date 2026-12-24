import {Highlights} from './performance'
import {DashboardStats} from './dashboardStats'
import {shortcuts,buying} from '../shared/history'
import {Search,Building2,CalendarDays,LogOut,LockKeyhole,Users,ShoppingCart,Truck,Boxes,ChartColumn,Database,ArrowUpRight} from 'lucide-react'
import type {View} from '../shared/types'
import {YearNotice} from './yearOpening'
import {BackupNotice,SafetyNotice} from './recovery'
import {followUps} from '../shared/settlement'
import {report} from '../shared/reports'
import {money} from '../shared/payables'
import {useState,useEffect,useRef} from 'react'
import {ChevronDown,Plus} from 'lucide-react'
export function PortalBrand({shop}:{shop?:string}){
 return <div className="portalBrand"><Building2 size={46}/><div><strong>{shop||'ShopDesk'}</strong><div>Agricultural Products &amp; Services</div></div></div>
}
const today=new Date()
const current=today.getFullYear()-(today.getMonth()<3?1:0)
export function YearChoice({v,busy,choose,logout}:{v:View,busy:boolean,choose:(y:number)=>void,logout:()=>void}){
 const years=[...new Set([...v.profile!.years,...Array.from({length:7},(_,i)=>current+1-i)])].sort((a,b)=>b-a)
 return <div className="welcome portal"><main><div className="entry">
 <PortalBrand shop={v.shop}/><form onSubmit={e=>{e.preventDefault();choose(Number(new FormData(e.currentTarget).get('financialYear')))}}><h2>Select Financial Year</h2>
 <p>Welcome, {v.me!.name}! Which financial year would you like to work in?</p>
 <label>Financial year<select name="financialYear" defaultValue={v.profile!.active||current}>{years.map(y=><option key={y} value={y}>{y}–{y+1}{y===current?' (Current)':''}{!v.profile!.years.includes(y)?' · New':''}</option>)}</select></label>
 <button disabled={busy}>Continue to System</button>
 <footer>Owner · {v.me!.name}</footer></form>
 <button className="secondary" disabled={busy} onClick={logout}>{v.automatic?'Sign out until restart':'Sign out'}</button></div></main></div>
}
const groups=[
 ['Master Entry',Users,'blue',['Account Master','Place Master','Broker Master','Party Name Master','Technical Master','Item Master']],
 ['Sales Entry',ShoppingCart,'green',['Point of sale',...Object.keys(shortcuts),'Sales Return']],
 ['Purchase Entry',Truck,'purple',['Purchases',...buying,'Cash book']],
 ['Inventory',Boxes,'orange',['Inventory']],
 ['Reports',ChartColumn,'red',['Reports','GST reports','Activity']],
 ['Directories',Users,'blue',['Customers','Suppliers','Products']],
 ['Sales / Purchase Data Retrieval',Search,'teal',['View Sales','View Purchases','Legacy records']],
 ['Backup & Restore',Database,'teal',['Migration preview','Backups']],
 ['Business Management',Building2,'blue',['Business','Opening balances','Year opening','Start official billing','Safety & settings','My password']]
] as const
function Launch({go}:{go:(route:string)=>void}){
 const [menu,open]=useState(''),[q,find]=useState('')
 const root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  function outside(e:PointerEvent){if(!root.current?.contains(e.target as Node))open('')}
  function keys(e:KeyboardEvent){
   if(e.key==='Escape')open('')
   if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();open('search');input.current?.focus();input.current?.select()}
  }
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',keys)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',keys)}
 },[])
 const results=groups.flatMap(([group,,,links])=>[...links].filter(n=>(group+' '+n).toLowerCase().includes(q.trim().toLowerCase())))
 const entries=menu==='sale'?['Point of sale',...Object.keys(shortcuts)]:menu==='buy'?['Purchases',...buying]:results
 return <div className="launch" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))open('')}}>
 <div className="jump"><Search size={16}/><input ref={input} aria-label="Find a module" placeholder="Find a module" value={q} onFocus={()=>open('search')} onClick={()=>open('search')} onChange={e=>{find(e.target.value);open('search')}} onKeyDown={e=>{if(e.key==='Enter'&&q.trim()&&results.length)go(results[0])}}/><kbd>Ctrl K</kbd></div>
 <button className="secondary" aria-expanded={menu==='buy'} onClick={()=>open(menu==='buy'?'':'buy')}><Truck size={17}/>New purchase<ChevronDown size={14}/></button>
 <button aria-expanded={menu==='sale'} onClick={()=>open(menu==='sale'?'':'sale')}><Plus size={17}/>New sale<ChevronDown size={14}/></button>
 {menu&&<div className={'jumpList '+menu}>{entries.map(n=><button key={n} onClick={()=>go(n)}>{n}<ArrowUpRight size={14}/></button>)}{!entries.length&&<p>No matching modules</p>}</div>}
 </div>
}
export function Dashboard({v,go,change,logout,lock,open}:{lock:()=>void,open:(i:number,month:string)=>void,v:View,go:(n:string)=>void,change:()=>void,logout:()=>void}){
 const today=new Date(),year=v.profile!.active!,r=report(v,true)
 const day=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-')
 const month=day.slice(0,7)
 const points=Array.from({length:12},(_,i)=>{
  const dt=new Date(year,i+3,1),ym=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')
  const x=r.periods.find(([k])=>k===ym)?.[1]
  return {ym,name:dt.toLocaleString('en',{month:'short'}),s:x?x.sales-x.credits:0n,p:x?x.bills-x.returns:0n}
 })
 const m=points.find(x=>x.ym===month)
 const due=r.balances.reduce((n,b)=>n+(b.net>0n?b.net:0n),0n)
 const [hover,point]=useState<number>()
 const focus=hover===undefined?m:points[hover]
 const max=Math.max(1,...points.flatMap(x=>[Math.abs(Number(x.s)),Math.abs(Number(x.p))]))
 const neg=points.some(x=>x.s<0n||x.p<0n)
 const recent=[...v.sales!.map(s=>({date:s.draft.date,label:s.number,party:s.customer||'Walk-in',value:BigInt(s.result.total)})),
  ...followUps(v).reverse().map(e=>({date:e.input.date,label:e.number,party:e.input.kind+' · '+e.input.invoice,value:BigInt(e.value)*(e.input.kind==='Collect'?1n:-1n)})),
  ...(v.originals||[]).filter(x=>x.type==='SV'||x.type==='SR').reverse().map(x=>({date:x.date,label:x.ref,party:x.party,value:x.type==='SR'?-x.amount:x.amount}))]
  .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4)
 return <div className="home"><header><PortalBrand shop={v.shop}/><div className="owner"><div><b>{v.me!.name}</b><small>Owner</small></div><button className="secondary" onClick={change}><CalendarDays size={16}/>{year}–{year+1}</button><button className="secondary" onClick={lock}><LockKeyhole size={16}/>Lock</button><button className="secondary" onClick={logout}><LogOut size={16}/>{v.automatic?'Sign out until restart':'Sign out'}</button></div></header>
 <main><div className="dashTitle"><div><h2>Dashboard Overview</h2><p>{today.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}{v.preferences?.official?'':' · Test workspace'}</p></div><Launch go={go}/></div>
 {!m&&<p>Showing totals for FY {year}–{year+1}. Choose the current year for daily figures.</p>}
 <YearNotice v={v} go={go}/>
 <BackupNotice v={v} go={go}/>
 <SafetyNotice v={v} go={go}/>
 {v.originalError&&<p role="alert">Original documents unavailable. Check the archive.</p>}
 <DashboardStats annual={r.total} due={due} monthly={m} v={v} day={day} active={!!m} months={points} payable={r.balances.reduce((n,b)=>b.net<0n?n-b.net:n,0n)} go={go}/>
 <Highlights v={v} day={day} open={open}/>
 <div className="charts"><article><div className="dashHeading"><h3>Sales &amp; purchases</h3><span>FY {year}–{year+1}</span></div>
 <div className="chartKey"><b>{focus?.name||'Year'}</b><span>Sales {money(focus?focus.s:r.total.sales-r.total.credits)}</span><span>Purchases {money(focus?focus.p:r.total.bills-r.total.returns)}</span></div>
 <div className="tradePlot" onMouseLeave={()=>point(undefined)}>
 {points.map((x,i)=><button key={x.ym} className={x===focus?'current':''} onFocus={()=>point(i)} onBlur={()=>point(undefined)} onMouseEnter={()=>point(i)} onClick={()=>open(2,x.ym)} title="Compare this month" aria-label={x.name+' sales '+money(x.s)+' purchases '+money(x.p)}>
 <span>{[x.s,x.p].map((v,k)=><i key={k} style={{height:Math.abs(Number(v))/max*(neg?48:95)+'%',bottom:((neg?50:0)+(v<0n?Number(v)/max*48:0))+'%'}}/>)}</span>{x.name}</button>)}
 </div></article>
 <article><div className="dashHeading"><h3>Recent sales activity</h3><button onClick={()=>go('View Sales')}>View all <ArrowUpRight size={14}/></button></div>
 {recent.length?recent.map((x,i)=><div className="recentBill" key={i}><div><b>{x.label}</b><small title={x.party}>{x.party}</small></div><span>{x.date.slice(5).split('-').reverse().join('-')}</span><b>{money(x.value)}</b></div>):<p>No sales recorded for this year.</p>}</article></div>
 {!!v.originals?.length&&<div className="liveStrip"><strong>FY {year}–{year+1} · Net sales {money(r.total.sales-r.total.credits)}</strong><button onClick={()=>go('Invoices')}>{v.originals.filter(x=>x.type==='SV').length} original sales</button><button onClick={()=>go('View Purchases')}>{v.originals.filter(x=>x.type==='DR').length} goods receipts</button><button onClick={()=>go('Products')}>{v.inventory!.products.length} products</button><button onClick={()=>go('Account Master')}>{v.book!.people.length} contacts</button></div>}
 <h2>System Modules</h2>
 <div className="modules">{groups.map(([name,Icon,color,links])=><article key={name}><h3><Icon className={color}/>{name}</h3>{links.map(n=><button key={n} onClick={()=>go(n)}>{n}<ArrowUpRight size={15}/></button>)}</article>)}</div>
 <footer>ShopDesk 0.19.2 · Local database</footer></main></div>
}
