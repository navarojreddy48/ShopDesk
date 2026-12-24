import {lstatSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import type {View} from '../shared/types'
import {Notice} from './inventory'
import {inspectTable} from './sourceFiles'
const fields={
 SETUP:'FIN_STRT FIN_END',MASTER:'CODE DESC TYPE CITY PHONE1',PARTY:'PARNAME CITY PHONENO MANDAL',
 ITEM:'ITEMCODE DESC ITEMGROUP UOM OPBALQTY STOCK PACKING TECHCODE',
 BATCH:'ITEMCODE BATCHNO MFGDATE1 EXPDATE1 OPQTY STOCKQTY',SALES2:'TYPE ITEMCODE BATCHNO QTY'
}
type Table=keyof typeof fields
type Row=Record<string,string>
export function readRows(table:Table,b:Buffer){
 const meta=inspectTable(table+'.DBF',b),h=b.readUInt16LE(8),w=b.readUInt16LE(10)
 const layout=new Map<string,[number,number]>()
 let offset=1,i=32
 for(;i<h&&b[i]!==13;i+=32){
  if(i+32>h)throw new Notice('Broken field descriptor in '+table)
  const name=b.toString('latin1',i,i+11).split('\0')[0].trim().toUpperCase(),size=b[i+16]
  if(!size||!name||layout.has(name))throw new Notice('Invalid column in '+table)
  layout.set(name,[offset,offset+size]);offset+=size
 }
 if(i>=h||offset!==w||meta.records>150000)throw new Notice('Unsupported table layout or size in '+table)
 const columns=fields[table].split(' ').map(k=>{
  const bounds=layout.get(k)
  if(!bounds&&k!=='MANDAL')throw new Notice(table+' lacks '+k)
  return {k,bounds}
 })
 const rows:Row[]=[]
 for(let j=0;j<meta.records;j++){
  const p=h+j*w
  if(b[p]===42)continue
  const r:Row={row:String(j+1)}
  for(const {k,bounds} of columns)r[k]=bounds?b.toString('latin1',p+bounds[0],p+bounds[1]).trim():''
  rows.push(r)
 }
 return {meta,rows}
}
const norm=(s:string)=>s.trim().replace(/\s+/g,' ').toUpperCase()
const digits=(s:string)=>s.replace(/\D/g,'')
function counts(keys:string[]){
 const m=new Map<string,number>()
 for(const k of keys)if(k)m.set(k,(m.get(k)||0)+1)
 return m
}
function qty(x:string){
 if(!x||!/^[-+]?\d+([.]\d{1,3}0*)?$/.test(x))return null
 const [a,b='']=x.replace(/^[-+]/,'').split('.')
 return BigInt(a+b.slice(0,3).padEnd(3,'0'))*(x.startsWith('-')?-1n:1n)
}
function date(x:string){
 if(!x)return ''
 const d=x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6)
 return /^\d{8}$/.test(x)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:'Invalid'
}
const units=new Map(Object.entries({kg:'kg',gr:'g',grm:'g',gm:'g',g:'g',ml:'ml',mls:'ml',lt:'L',ltr:'L',l:'L',bag:'bag',pack:'pack',unit:'unit',tonne:'tonne'}))
const groups=new Map(Object.entries({F:'Fertilizer',P:'Pesticide',S:'Seed',COTT:'Seed',MAZE:'Seed'}))
export type Candidate={section:string,row:string,code:string,name:string,mapping:string,stock:string,issues:string[]}
export function migration(dir:string,v:View){
 const names=readdirSync(dir)
 const manifest:ReturnType<typeof inspectTable>[]=[]
 function load(t:Table){
  const matches=names.filter(n=>n.toUpperCase()===t+'.DBF')
  if(matches.length!==1)throw new Notice('Expected one '+t+'.DBF in the selected year folder.')
  const path=join(dir,matches[0]),st=lstatSync(path)
  if(!st.isFile()||st.isSymbolicLink()||st.size>64*1024*1024)throw new Notice('Select ordinary DBF tables up to 64 MiB.')
  const {meta,rows}=readRows(t,readFileSync(path))
  manifest.push(meta);return rows
 }
 const setup=load('SETUP'),year=Number(setup[0]?.FIN_STRT.slice(0,4))
 if(setup.length!==1||!Number.isInteger(year)||year<1900||year>2199||setup[0].FIN_STRT!==year+'0401'||setup[0].FIN_END!==(year+1)+'0331')throw new Notice('Check the financial year dates in SETUP.')
 const master=load('MASTER'),party=load('PARTY'),items=load('ITEM'),batches=load('BATCH'),lines=load('SALES2')
 const contacts=master.filter(r=>['CUSTOMER','SUPPLIER'].includes(norm(r.TYPE)))
 const result:Candidate[]=[]
 const add=(c:Candidate)=>{
  if(/[^ -~]/.test(c.name+c.code+c.mapping.replace(/[—…]/g,"")))c.issues.push('Check source encoding')
  result.push(c)
 }
 const people=v.book!.people,products=v.inventory!.products
 const phones=counts([...contacts.map(x=>digits(x.PHONE1)),...party.map(x=>digits(x.PHONENO)),...people.map(x=>digits(x.phone))])
 const namesUsed=counts([...contacts.map(x=>norm(x.DESC)),...party.map(x=>norm(x.PARNAME)),...people.map(x=>norm(x.name))])
 const codes=counts([...contacts.map(x=>norm(x.CODE)),...people.map(x=>norm(x.code))])
 for(const r of [...contacts,...party]){
  const farmer=!('CODE' in r),name=farmer?r.PARNAME:r.DESC,phone=digits(farmer?r.PHONENO:r.PHONE1)
  const code=farmer?'LGF'+year+'-P'+r.row:norm(r.CODE),issues:string[]=[]
  if(!name||name.length>120)issues.push('Check name')
  if(!/^[A-Z0-9][A-Z0-9._/-]{0,31}$/.test(code))issues.push('Invalid account code')
  if((codes.get(code)||0)>(farmer?0:1))issues.push('Account code conflict')
  if((phones.get(phone)||0)>1)issues.push('Shared phone')
  if(phone&&(phone.length<6||phone.length>15))issues.push('Check phone')
  if((namesUsed.get(norm(name))||0)>1)issues.push('Repeated name')
  if(farmer&&!phone)issues.push('No phone')
  add({section:farmer?'Farmers':norm(r.TYPE)==='SUPPLIER'?'Suppliers':'Customers',row:r.row,name,code,mapping:[r.CITY,r.MANDAL,phone?'…'+phone.slice(-4):''].filter(Boolean).join(' / '),stock:'',issues})
 }
 const sku=(r:Row)=>norm(r.ITEMCODE),key=(r:Row)=>JSON.stringify([sku(r),norm(r.BATCHNO)])
 const skus=counts(items.map(sku)),lots=counts(batches.map(key)),itemNames=counts([...items.map(x=>norm(x.DESC)),...products.map(x=>norm(x.name))])
 const existing=new Map(products.map(x=>[norm(x.sku),x.id]))
 const currentLots=new Set(v.inventory!.lots.map(l=>JSON.stringify([l.product,norm(l.number)])))
 const itemDelta=new Map<string,bigint>(),lotDelta=new Map<string,bigint>(),lotTotals=new Map<string,bigint>()
 const uncertain=new Set<string>()
 const sum=(m:Map<string,bigint>,k:string,n:bigint)=>m.set(k,(m.get(k)||0n)+n)
 let unmatched=0,ignored=0,invalid=0,missingItems=0
 for(const l of lines){
  const k=sku(l),q=qty(l.QTY),type=norm(l.TYPE)
  if(!skus.has(k))missingItems++
  if(!['SV','DR','SR','RP','OP'].includes(type)){ignored++;if(type!=='PV')uncertain.add(k);continue}
  if(q===null){invalid++;uncertain.add(k);continue}
  const n=['SV','RP'].includes(type)?-q:q
  if(type!=='OP')sum(itemDelta,k,n)
  if(!lots.has(key(l))){unmatched++;uncertain.add(k)}
  sum(lotDelta,key(l),n)
 }
 for(const b of batches){
  const n=qty(b.STOCKQTY)
  if(n!==null)sum(lotTotals,sku(b),n)
  else uncertain.add(sku(b))
 }
 const blocked=new Set<string>()
 for(const r of items){
  const code=sku(r),issues:string[]=[],category=groups.get(norm(r.ITEMGROUP)),unit=units.get(r.UOM.toLowerCase())
  const op=qty(r.OPBALQTY),stock=qty(r.STOCK)
  if(!code||code.length>48||!r.DESC||r.DESC.length>100)issues.push('Check SKU or name')
  if((skus.get(code)||0)>1||existing.has(code))issues.push('SKU conflict')
  if((itemNames.get(norm(r.DESC))||0)>1)issues.push('Repeated product name')
  if(!unit||!category)issues.push('Review unit or group')
  if(stock===null||op===null)issues.push('Invalid quantity')
  else{
   if(stock<0n)issues.push('Negative stock')
   if(stock!==op+(itemDelta.get(code)||0n))issues.push('Item movement mismatch')
   if(stock!==(lotTotals.get(code)||0n))issues.push('Batch total differs')
  }
  if(uncertain.has(code))issues.push('Incomplete movement links')
  add({section:'Products',row:r.row,code,name:r.DESC,mapping:[category||'Group '+r.ITEMGROUP,unit||'Unit '+r.UOM,r.PACKING,r.TECHCODE].filter(Boolean).join(' / '),stock:r.OPBALQTY+' → '+r.STOCK,issues})
  if(issues.length)blocked.add(code)
 }
 const openings=new Map<string,bigint>(),closings=new Map<string,bigint>()
 for(const b of batches){sum(openings,key(b),qty(b.OPQTY)??0n);sum(closings,key(b),qty(b.STOCKQTY)??0n)}
 for(const b of batches){
  const code=sku(b),k=key(b),issues:string[]=[],made=date(b.MFGDATE1),exp=date(b.EXPDATE1)
  if(!skus.has(code))issues.push('Unknown SKU')
  if(blocked.has(code))issues.push('Check parent product')
  if(!b.BATCHNO||b.BATCHNO.length>48)issues.push('Check batch number')
  if(lots.get(k)!>1||currentLots.has(JSON.stringify([existing.get(code),norm(b.BATCHNO)])))issues.push('Batch conflict')
  if(made==='Invalid'||exp==='Invalid'||made&&exp&&exp<made)issues.push('Invalid dates')
  if(!exp)issues.push('Missing expiry')
  const stock=qty(b.STOCKQTY)
  if(stock===null||(b.OPQTY&&qty(b.OPQTY)===null))issues.push('Invalid quantity')
  else if(stock<0n)issues.push('Negative stock')
  if(closings.get(k)!==openings.get(k)!+(lotDelta.get(k)||0n))issues.push('Batch movement mismatch')
  add({section:'Batches',row:b.row,code,name:b.BATCHNO,mapping:(made||'—')+' / '+(exp||'—'),stock:(b.OPQTY||'Blank')+' → '+b.STOCKQTY,issues})
 }
 return {year,blankOpenings:batches.filter(b=>!b.OPQTY).length,manifest,rows:result,excluded:master.length-contacts.length,unmatched,ignored,invalid,missingItems,lines:lines.length}
}
export type Migration=ReturnType<typeof migration>
