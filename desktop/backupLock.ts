import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'
// Copies made with a backup password start with this marker, the workspace id and a random salt.
// Older copies start with the workspace id and use the sign-in password from that date.
const marker=Buffer.from('SDB2')
export type Lock={key:Buffer,salt:Buffer}
export const isLocked=(b:Uint8Array)=>marker.equals(b.subarray(0,4))
export const signInKey=(password:string,id:string)=>scryptSync(password,'ShopDesk-v3:'+id,32,{N:32768,r:8,p:2,maxmem:64*1024*1024})
export const backupKey=(password:string,salt:Buffer)=>scryptSync(password,Buffer.concat([Buffer.from('ShopDesk-backup:'),salt]),32,{N:131072,r:8,p:1,maxmem:256*1024*1024})
const start=(b:Buffer)=>isLocked(b)?56:36
export const identityOf=(b:Buffer)=>b.subarray(start(b)===56?4:0,start(b)===56?40:36).toString()
export const saltOf=(b:Buffer)=>b.subarray(40,56)
export const newLock=(password:string):Lock=>{const salt=randomBytes(16);return {key:backupKey(password,salt),salt}}
export function encrypt(plain:Buffer,id:string,key:Buffer,salt?:Buffer){
 const head=salt?Buffer.concat([marker,Buffer.from(id),salt]):Buffer.from(id),iv=randomBytes(12)
 const c=createCipheriv('aes-256-gcm',key,iv)
 c.setAAD(head)
 const payload=Buffer.concat([c.update(plain),c.final()])
 return Buffer.concat([head,iv,c.getAuthTag(),payload])
}
export function decrypt(b:Buffer,key:Buffer){
 const at=start(b),d=createDecipheriv('aes-256-gcm',key,b.subarray(at,at+12))
 d.setAAD(b.subarray(0,at));d.setAuthTag(b.subarray(at+12,at+28))
 return Buffer.concat([d.update(b.subarray(at+28)),d.final()])
}
