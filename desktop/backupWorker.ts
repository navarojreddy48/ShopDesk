import {parentPort,workerData} from 'node:worker_threads'
import {DatabaseSync} from 'node:sqlite'
import {writeVerifiedCopy,type CopyJob} from './recovery'
import {Notice} from './inventory'

// Runs a whole backup on its own read-only connection so the billing screen stays responsive.
const {path,job}=workerData as {path:string,job:CopyJob}
const db=new DatabaseSync(path,{readOnly:true})
try{
 db.exec('PRAGMA busy_timeout=5000')
 parentPort!.postMessage({file:writeVerifiedCopy(db,{...job,key:Buffer.from(job.key),salt:job.salt&&Buffer.from(job.salt)})})
}catch(e){
 const x=e as Error
 parentPort!.postMessage({notice:e instanceof Notice?x.message:undefined,name:x.name,stack:x.stack,errcode:(e as {errcode?:number}).errcode})
}finally{db.close()}
