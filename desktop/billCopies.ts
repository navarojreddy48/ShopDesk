import type {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {year} from './profile'

// Readable copies of bills written in the old software.
export const copySchema=z.strictObject({
 period:year,id:z.string().regex(/^original-\d+$/),ref:z.string().max(180).regex(/^(?:[FPSO]R\/\d+|(?:PV|DR)\/.*\/.+)$/),
 date:z.iso.date(),party:z.string().trim().min(1).max(400),
 lines:z.array(z.strictObject({item:z.string().trim().min(1).max(600),qty:z.string().regex(/^\d{1,10}(\.\d{1,3})?$/),rate:z.string().regex(/^\d{1,10}(\.\d{1,4})?$/),amount:z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)})).min(1).max(500)
}).refine(c=>c.date>=c.period+'-04-01'&&c.date<=(c.period+1)+'-03-31')
export type BillCopy=z.infer<typeof copySchema>
export function billCopies(db:DatabaseSync):BillCopy[]{
 return db.prepare('SELECT data FROM bill_copies').all().map(r=>copySchema.parse(JSON.parse(String(r.data))))
}
export function writeCopy(db:DatabaseSync,c:BillCopy){
 db.prepare('INSERT OR REPLACE INTO bill_copies VALUES(?,?,?,?)').run(c.period,c.id,c.ref,JSON.stringify(c))
}
