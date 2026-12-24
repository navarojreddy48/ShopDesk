import {createHash} from 'node:crypto'
import {access,mkdir,open,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {isLocked} from './backupLock'

// Daily encrypted copies on a drive or folder the owner chose. Only our own files are ever removed.
export const offsiteFolder=(folder:string)=>join(folder,'ShopDesk backups')
const pattern=/^\d{13}-(manual|hourly|safety)-[a-f0-9-]{36}\.shopdesk$/
const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const localDay=(time:number)=>{const d=new Date(time);return d.getFullYear()+'/'+d.getMonth()+'/'+d.getDate()}
export const copiedToday=(last:string|undefined,now:number)=>!!last&&localDay(Date.parse(last))===localDay(now)
// Keep one copy a day for 60 days, then one a month.
export function oldCopies(files:string[],now=Date.now()){
 const kept=new Set<string>()
 return files.filter(f=>pattern.test(f)).sort().reverse().filter(file=>{
  const time=Number(file.slice(0,13)),d=new Date(time)
  const slot=now-time<60*86400000?localDay(time):d.getFullYear()+'/'+d.getMonth()
  if(kept.has(slot))return true
  kept.add(slot);return false
 })
}
export async function copyOffsite(source:string,file:string,folder:string,now=Date.now()){
 if(!pattern.test(file))throw Error('Not a backup file')
 await access(folder)
 const bytes=await readFile(join(source,file))
 if(!isLocked(bytes))throw Error('Backup password required')
 const target=offsiteFolder(folder),path=join(target,file),part=path+'.partial'
 await mkdir(target,{recursive:true})
 try{
  await writeFile(part,bytes)
  const handle=await open(part,'r+')
  try{await handle.sync()}finally{await handle.close()}
  if(digest(await readFile(part))!==digest(bytes))throw Error('The copy could not be verified')
  await rename(part,path)
 }catch(e){await rm(part,{force:true}).catch(()=>{});throw e}
 for(const old of oldCopies(await readdir(target),now))await rm(join(target,old),{force:true}).catch(()=>{})
 return path
}
