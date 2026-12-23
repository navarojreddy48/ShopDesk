import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'

// The reviewed FY 2026-27 catalogue is private shop data. It stays on this computer in legacy-data, which Git ignores.
// Each row is SKU, name, technical name, group, packing, unit and HSN. Codes are strings to preserve leading zeros.
let file=join(__dirname,'..','..','legacy-data','hsn-catalogue.json')
const text=z.string()
const catalogue=z.array(z.tuple([text,text,text,text,text,text,z.string().regex(/^[0-9]{4}([0-9]{2}){0,2}$/)]))
type Catalogue=Map<string,string[]>
// An installed copy has no legacy-data folder, so it reads the catalogue from the ShopDesk data folder.
export const useCatalogue=(path:string)=>{file=path}
export const readCatalogue=(path=file):Catalogue=>new Map(existsSync(path)?catalogue.parse(JSON.parse(readFileSync(path,'utf8'))).map(([sku,...fields])=>[sku,fields]):[])
let saved:Catalogue|undefined
export function matchedHsn(item:Record<string,string>,technical:string,category:string,index=saved??=readCatalogue()){
 const row=index.get(item.ITEMCODE.toUpperCase())
 if(!row)return ''
 const [name,tech,group,pack,unit,code]=row
 const expected=group==='F'?'Fertilizer':group==='P'?'Pesticide':'Seed'
 return name===item.DESC&&technical===tech&&group===item.ITEMGROUP&&pack===item.PACKING&&unit===item.UOM&&category===expected?code:''
}
