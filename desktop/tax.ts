import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {Notice} from './inventory'
const amount=z.number().int().min(0).max(99999999999999)
const split=z.strictObject({base:amount,cg:amount,sg:amount,ig:amount})
const form=z.strictObject({request:z.string().uuid(),period:z.number().int(),document:z.number().int().positive(),revision:z.number().int().nonnegative(),gstin:z.string().trim().toUpperCase().regex(/^([0-9]{2}[A-Z0-9]{13})?$/),books:split,portal:split.nullable(),note:z.string().trim().min(1).max(140)})
export const taxSchema=z.array(form)
export type TaxReview=z.infer<typeof form>
export function migrateTax(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`CREATE TABLE tax_reviews(request TEXT PRIMARY KEY,document INTEGER NOT NULL REFERENCES purchase_docs(id),revision INTEGER NOT NULL,snapshot TEXT NOT NULL,UNIQUE(document,revision)) STRICT;
 PRAGMA user_version=10; COMMIT`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function reviews(db:DatabaseSync,all=false):TaxReview[]{
 return db.prepare('SELECT snapshot FROM tax_reviews '+(all?'':'WHERE document IN (SELECT id FROM purchase_docs WHERE period=(SELECT active FROM profile))')+' ORDER BY rowid').all().map(r=>form.parse(JSON.parse(String(r.snapshot))))
}
export function postTax(db:DatabaseSync,input:unknown,restore=false){
 const a=form.parse(input)
 if(!restore&&a.period!==db.prepare('SELECT active FROM profile').get()?.active)throw new Notice('Review the selected year.')
 const old=db.prepare('SELECT snapshot FROM tax_reviews WHERE request=?').get(a.request)
 if(old){
  if(!restore&&old.snapshot===JSON.stringify(a))return
  throw new Notice('Duplicate tax review request.')
 }
 const d=db.prepare("SELECT sum(l.amount) total FROM purchase_docs d JOIN purchase_lines l ON d.id=l.document WHERE d.id=? AND d.period=? AND d.kind IN ('Bill','Return')").get(a.document,a.period)
 if(!d?.total||Object.values(a.books).reduce((n,x)=>n+x,0)!==d.total)throw new Notice('The base and taxes must add up to the purchase document total.')
 if(a.books.ig&&(a.books.cg||a.books.sg))throw new Notice('Enter either local tax or IGST for this document.')
 if(a.portal&&!a.gstin)throw new Notice('Enter the supplier GSTIN before comparing GSTR-2B.')
 if(db.prepare('SELECT count(*) n FROM tax_reviews WHERE document=?').get(a.document)?.n!==a.revision)throw new Notice('Review changed. Reopen the document.')
 db.prepare('INSERT INTO tax_reviews VALUES(?,?,?,?)').run(a.request,a.document,a.revision,JSON.stringify(a))
 return 'Purchase GST reviewed for document '+a.document
}
