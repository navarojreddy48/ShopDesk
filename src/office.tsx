import {createContext,useContext} from 'react'
import type {Preferences,Profile} from '../shared/types'

// Settings that documents and prints need, wherever they are opened from.
export type InvoiceChoices=NonNullable<Preferences['invoice']>
export const plainInvoice:InvoiceChoices={logo:'',id:'',paper:'Half',telugu:false,bank:false}
export const Office=createContext<{official:boolean,invoice:InvoiceChoices,contacts?:string[],details?:Profile['legacyProfile']}>({official:false,invoice:plainInvoice})
export const trialText='TEST COPY · NOT FOR TAX USE'
export function TrialLabel({official}:{official?:boolean}){
 const office=useContext(Office)
 return official??office.official?null:<strong>{trialText}</strong>
}
