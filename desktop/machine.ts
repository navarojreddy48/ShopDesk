import {execFile} from 'node:child_process'
import {parse} from 'node:path'

// Facts about this PC that Windows only reports through PowerShell. Every answer may be unknown.
function ask(script:string){
 return new Promise<string>(resolve=>{
  if(process.platform!=='win32')return resolve('')
  const shell=(process.env.SystemRoot||'C:\\Windows')+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
  execFile(shell,['-NoProfile','-NonInteractive','-Command',script],{timeout:20000,windowsHide:true},(error,out)=>resolve(error?'':out.trim()))
 })
}
const letter=(path:string)=>/^[A-Za-z]:/.test(path)?parse(path).root[0].toUpperCase():''
export type Encryption='on'|'off'|'unknown'
export const readEncryption=(answer:string):Encryption=>['1','3'].includes(answer)?'on':['2','4','5'].includes(answer)?'off':'unknown'
export async function diskEncryption(path:string):Promise<Encryption>{
 const drive=letter(path)
 return drive?readEncryption(await ask("(New-Object -ComObject Shell.Application).NameSpace('"+drive+":').Self.ExtendedProperty('System.Volume.BitLockerProtection')")):'unknown'
}
// Two drive letters can be parts of one physical disk, which would fail together.
export async function sameDisk(a:string,b:string):Promise<boolean|null>{
 const x=letter(a),y=letter(b)
 if(!x||!y)return y?null:false
 if(x===y)return true
 const parts=(await ask("(Get-Partition -DriveLetter "+x+").DiskNumber; (Get-Partition -DriveLetter "+y+").DiskNumber")).split(/\s+/)
 return parts.length===2&&parts.every(p=>/^\d+$/.test(p))?parts[0]===parts[1]:null
}
