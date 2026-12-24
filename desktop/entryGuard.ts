import {DatabaseSync} from 'node:sqlite'
import {Notice} from './inventory'
import {showDate} from '../shared/dates'
import type {Command} from '../shared/types'

// Commands that post dated records, change balances dated 1 April, or change stock and GST figures of a finished period.
export const entryDates=new Set<Command>(['sale','purchase','settle','cash','opening','openings','openYear','move','tax'])
const day=(x:unknown)=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)?x:''
function datesOf(db:DatabaseSync,cmd:Command,data:Record<string,unknown>){
 if(cmd==='opening'||cmd==='openings')return [data.period+'-04-01']
 if(cmd==='openYear')return [data.to+'-04-01']
 // Stock changes carry no date, so they belong to the last day of their year.
 if(cmd==='move')return typeof data.period==='number'?[data.period+1+'-03-31']:[]
 if(cmd==='tax')return [day(typeof data.document==='number'?db.prepare('SELECT date AS d FROM purchase_docs WHERE id=?').get(data.document)?.d:'')].filter(Boolean)
 const dates=[day(data.date)]
 // Changing a saved bill also changes the day it was first posted on.
 if(cmd==='sale'&&data.revision!==undefined)dates.push(day(db.prepare("SELECT json_extract(snapshot,'$.draft.date') AS d FROM sales WHERE request=?").get(String(data.request))?.d))
 if(cmd==='purchase'&&data.previous)dates.push(day(db.prepare('SELECT date AS d FROM purchase_docs WHERE request=?').get(String(data.request))?.d))
 return dates.filter(Boolean)
}
// Returns the counted day that needs a reason, or nothing. Locked books always refuse.
export function checkEntryDate(db:DatabaseSync,cmd:Command,data:Record<string,unknown>){
 const dates=datesOf(db,cmd,data)
 const row=db.prepare("SELECT data FROM app_settings WHERE name='books'").get()
 const through=row?String(JSON.parse(String(row.data)).through):''
 const locked=dates.find(d=>through&&d<=through)
 if(locked)throw new Notice('Books are locked through '+showDate(through)+'. Use a later date, or change the lock in Safety & settings.')
 if(cmd.startsWith('open')||cmd==='move'||cmd==='tax'||cmd==='cash'&&['Count','Bank review','Opening'].includes(String(data.kind)))return ''
 const counted=db.prepare("SELECT 1 FROM cash_entries WHERE json_extract(snapshot,'$.kind')='Count' AND json_extract(snapshot,'$.date')=? LIMIT 1")
 return dates.find(d=>counted.get(d))||''
}
