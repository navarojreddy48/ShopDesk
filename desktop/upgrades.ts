import {DatabaseSync} from 'node:sqlite'
import {copyFileSync,existsSync,mkdirSync,readdirSync,renameSync,rmSync} from 'node:fs'
import {basename,join} from 'node:path'

// A plain copy of the database is taken before a newer ShopDesk changes it, so the previous version can be used again.
const pattern=/^(\d{13})-db(\d{1,3})-from-([0-9A-Za-z.]{1,40})\.sqlite$/
const keep=3
export type UpgradeCopy={file:string,time:number,schema:number,from:string}
export const upgradeFolder=(path:string)=>path+'.upgrades'
export function upgradeCopies(path:string):UpgradeCopy[]{
 try{
  return readdirSync(upgradeFolder(path)).sort().reverse().flatMap(file=>{
   const m=pattern.exec(file)
   return m?[{file,time:Number(m[1]),schema:Number(m[2]),from:m[3]}]:[]
  })
 }catch{return []}
}
const tables=(db:DatabaseSync)=>db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r=>String(r.name))
export function copyBeforeUpgrade(db:DatabaseSync,path:string,schema:number,from:string){
 const folder=upgradeFolder(path)
 mkdirSync(folder,{recursive:true})
 const file=Date.now()+'-db'+schema+'-from-'+(from.replace(/[^0-9A-Za-z.]/g,'')||'earlier')+'.sqlite',part=join(folder,file+'.partial')
 rmSync(part,{force:true})
 try{
  db.prepare('VACUUM INTO ?').run(part)
  const copy=new DatabaseSync(part,{readOnly:true})
  try{
   if(copy.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok')throw Error('Upgrade copy failed its integrity check')
   for(const name of tables(db)){
    const count='SELECT count(*) AS n FROM "'+name.replaceAll('"','""')+'"'
    if(db.prepare(count).get()!.n!==copy.prepare(count).get()!.n)throw Error('Upgrade copy is incomplete')
   }
  }finally{copy.close()}
  renameSync(part,join(folder,file))
 }catch(e){rmSync(part,{force:true});throw e}
 for(const old of upgradeCopies(path).slice(keep))try{rmSync(join(folder,old.file))}catch{/* Retried at the next upgrade. */}
 return file
}
// Put an upgrade copy back. The database it replaces is renamed, never deleted. Call only after the store is closed.
export function goBack(path:string,file:string,now=Date.now()){
 if(!pattern.test(file)||basename(file)!==file)throw Error('Unknown upgrade copy')
 const source=join(upgradeFolder(path),file),ready=path+'.returning',aside=path+'.replaced-'+now
 copyFileSync(source,ready)
 const copy=new DatabaseSync(ready,{readOnly:true})
 try{if(copy.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok')throw Error('Upgrade copy is damaged')}
 catch(e){copy.close();rmSync(ready,{force:true});throw e}
 copy.close()
 for(const tail of ['-wal','-shm'])if(existsSync(path+tail))renameSync(path+tail,aside+tail)
 renameSync(path,aside)
 try{renameSync(ready,path)}catch(e){renameSync(aside,path);throw e}
 return aside
}
