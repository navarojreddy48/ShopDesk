import type {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {readFileSync,readdirSync,lstatSync} from 'node:fs'
import {z} from 'zod'
import {Notice} from './inventory'

// Read-only inspection of the old software's DBF files.
const fileName=z.string().regex(/^[A-Z0-9_-]{1,48}\.DBF$/)
export const manifest=z.array(z.strictObject({file:fileName,records:z.number().int().nonnegative(),deleted:z.number().int().nonnegative(),digest:z.string().regex(/^[a-f0-9]{64}$/)}).refine(r=>r.deleted<=r.records)).max(500)
export function inspectTable(file:string,b:Buffer){
  if(b.length<33)throw new Notice('Incomplete DBF header.')
  const records=b.readUInt32LE(4),h=b.readUInt16LE(8),w=b.readUInt16LE(10)
  if(![3,48].includes(b[0])||h<33||w<1||h+records*w>b.length)throw new Notice('Unsupported or truncated DBF table.')
  let deleted=0
  for(let j=h;j<h+records*w;j+=w){
   if(b[j]===42)deleted++
   else if(b[j]!==32)throw new Notice('Invalid DBF row marker.')
  }
  return {file:file.toUpperCase(),records,deleted,digest:createHash('sha256').update(b).digest('hex')}
}
export function inspectFolder(dir:string){
 const rows=[]
 for(const file of readdirSync(dir).filter(n=>/\.dbf$/i.test(n))){
  const path=join(dir,file),stat=lstatSync(path)
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>64*1024*1024||rows.length>=500)throw new Notice('Choose a single year folder of ordinary DBF files.')
  const b=readFileSync(path)
  rows.push(inspectTable(file,b))
 }
 if(!rows.length)throw new Notice('Choose an extracted financial-year folder containing DBF files.')
 return manifest.parse(rows)
}
export function stage(db:DatabaseSync,rows:z.infer<typeof manifest>){
 db.exec('DELETE FROM staging')
 const put=db.prepare('INSERT INTO staging VALUES(?,?,?,?)')
 for(const r of rows)put.run(r.file,r.records,r.deleted,r.digest)
}
export function scan(db:DatabaseSync,dir:string){stage(db,inspectFolder(dir))}
