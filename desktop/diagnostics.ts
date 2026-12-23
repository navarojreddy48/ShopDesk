import {appendFileSync,renameSync,statSync} from 'node:fs'
import {z} from 'zod'

// Record the operation and stack only. Never write form values, names, balances or passwords.
export function errorLog(file:string){
 return (action:string,error:unknown)=>{
  try{
   try{if(statSync(file).size>1024*1024)renameSync(file,file+'.old')}catch{/* First entry. */}
   if(error instanceof Error&&error.cause)error=error.cause
   const e=error as {name?:string,code?:string,errcode?:number,stack?:string}
   // Parser and validation messages can quote the rejected value.
   const plain=error instanceof SyntaxError||error instanceof z.ZodError
   const stack=String(e?.stack||'').split('\n').filter((line,i)=>/^\s+at /.test(line)||i===0&&!plain).slice(0,12).join('\n')
   appendFileSync(file,[new Date().toISOString(),action,e?.name||'Error',e?.code||'',e?.errcode??''].join(' | ')+'\n'+stack+'\n')
  }catch{/* Logging must never interrupt billing. */}
 }
}
