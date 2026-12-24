import {readFileSync} from 'node:fs'
import {release,totalmem} from 'node:os'
import type {Store} from './store'

// A text file the owner can send for help. It holds versions, sizes, counts and code locations, never names or amounts.
export function supportReport(db:Store,log:string,versions:{app:string,electron:string},screen:string){
 let errors='No errors recorded.'
 try{
  errors=readFileSync(log,'utf8').split('\n').slice(-150).join('\n').replace(/([A-Za-z]:)?[\\/]+Users[\\/]+[^\\/\s:]+/gi,'<user folder>')
 }catch{/* No log yet. */}
 const h=db.health(),off=db.offsite()
 return ['ShopDesk support report · '+new Date().toISOString(),
  'Customer names, phone numbers, balances and bills are not included.','',
  'ShopDesk '+versions.app+' · Electron '+versions.electron+' · Windows '+release()+' · '+Math.round(totalmem()/1073741824)+' GB memory',
  'Window '+screen,'Disk encryption '+(db.machine.encryption||'unknown'),
  'Database version '+h.schema+' · '+h.megabytes+' MB · integrity '+(h.integrity==='ok'?'ok':'FAILED'),
  'Rows '+Object.entries(h.counts).map(([k,n])=>k+' '+n).join(', '),
  'Backups on this PC '+h.backups+' · Off-PC copy '+(off?(off.last||'never')+(off.failed?' · last attempt failed':''):'not set'),
  '','Recent backup results',...h.recovery.map(r=>[r.created,r.kind,r.result].join(' · ')),'','Recent errors',errors].join('\r\n')
}
