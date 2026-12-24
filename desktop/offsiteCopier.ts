import {copiedToday,copyOffsite} from './offsite'
import {isLocked} from './backupLock'
import {closeSync,openSync,readSync} from 'node:fs'
import {join} from 'node:path'
import type {Store} from './store'

// Copies the newest password-protected backup once a day, and retries every ten minutes while the drive is missing.
export function offsiteCopier(db:Store,log:(action:string,error:unknown)=>void){
 let running:Promise<boolean>|undefined,tried=0
 function newest(){
  return db.recovery.list().find(file=>{
   try{
    const head=Buffer.alloc(4),fd=openSync(join(db.recovery.folder,file),'r')
    try{readSync(fd,head,0,4,0)}finally{closeSync(fd)}
    return isLocked(head)
   }catch{return false}
  })
 }
 async function run(force:boolean,now:number){
  const saved=db.offsite()
  if(!saved||!force&&(copiedToday(saved.last,now)||now-tried<600000))return false
  const file=newest()
  if(!file){if(force)throw Error('No protected backup');return false}
  // Never call an old copy today's copy.
  if(!force&&now-Number(file.slice(0,13))>86400000)return false
  tried=now
  try{
   await copyOffsite(db.recovery.folder,file,saved.folder,now)
   if(db.offsite()?.folder===saved.folder)db.saveOffsite({...saved,last:new Date(now).toISOString(),file,failed:undefined})
   return true
  }catch(e){
   if(!saved.failed)log('off-PC copy',e)
   const code=(e as {code?:string}).code
   if(db.offsite()?.folder===saved.folder)db.saveOffsite({...saved,failed:code==='ENOENT'?'The drive or folder is not connected.':code==='ENOSPC'?'The drive is full.':'The copy could not be written.'})
   throw e
  }
 }
 return {copy(force=false,now=Date.now()){
  running??=run(force,now).finally(()=>{running=undefined})
  return running
 }}
}
