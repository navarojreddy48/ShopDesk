export type Profile={billing?:Record<string,number>,legacyProfile?:{year?:number,alternate:string,fertilizer:string,wholesale:string,pesticide:string,seed:string,cotton:string,bank:string,branch:string,accountTail:string,ifsc:string},address:string,gstin:string,phone:string,active:number|null,years:number[],stats:{files:number,records:number,deleted:number},log:{created:string,kind:string,result:string}[]}
export type Preview={drafts?:number,held?:number,shop:string,created:string,years:number,files:number,products:number,movements:number,contacts:number,openings:number,purchases:number,sales:number,masters:number,tax:number,cash:number,settlements:number}
export type Preferences={idle:number,printer?:string,books?:string,invoice?:{logo:string,id:string,paper:'A4'|'Half'|'A5'|'80',telugu:boolean,bank:boolean},official?:{accountant:string,approved:string,started:string},encryption?:'on'|'off'|'unknown',offsite?:{folder:string,sameDisk:boolean|null,last?:string,failed?:string,missed:boolean},numbers?:{confirm:boolean,last:Record<string,number>},upgrades:{file:string,time:number,schema:number,from:string}[]}
export type View={locked?:boolean,preferences?:Preferences,backupLock?:{state:'none'|'ready'|'broken',weak:string[]},relocked?:{done:number,left:number},yearPlan?:import('./yearOpening').YearPlan,nextStarted?:boolean,late?:import('./settlement').Late,later?:import('./settlement').Entry[],sourceUse?:Record<number,number>,sourceRefs?:Record<number,string>,openingItems?:Record<number,{revision:number,items:[string,string][]}>,verification?:string,priorClosing?:Record<number,string>,copies?:import('../desktop/billCopies').BillCopy[],automatic?:boolean,protectedIds?:number[],originals?:import("../desktop/legacy").OriginalDoc[],originalError?:boolean,first:boolean, me?:{name:string}, shop?:string,events?:{time:string,action:string,actor:string}[],profile?:Profile,backups?:string[],masters?:import("../desktop/master").Masters,tax?:import("../desktop/tax").TaxReview[],cash?:import("../desktop/cash").Voucher[],settlements?:import("./settlement").Entry[],sales?:import("./sales").Invoice[],purchases?:import("../desktop/purchases").Purchases,book?:import("../desktop/parties").Book,inventory?:import("../desktop/inventory").Stock,preview?:Preview}
export type PriorSource={id:number,document:number,party:number,kind:string,ref:string,date:string,lot:number,quantity:number,left:number}
export type PriorEntries={year:number,billing?:Record<string,number>,sales:import('./sales').Invoice[],settlements:import('./settlement').Entry[],sources:PriorSource[]}
export type Result={view:View,error?:string,needsReason?:string,notice?:string}
export type Command='lock'|'unlock'|'preferences'|'books'|'numbers'|'official'|'eraseIds'|'openings'|'offsite'|'rollback'|'diagnostics'|'status'|'setup'|'login'|'logout'|'settings'|'access'|'password'|'business'|'year'|'backup'|'backupKey'|'preview'|'restore'|'check'|'folder'|'external'|'scan'|'cancel'|'product'|'lot'|'move'|'party'|'opening'|'openYear'|'purchase'|'billCopy'|'sale'|'settle'|'cash'|'tax'|'master'
export type Bridge=Record<Command,(data?:unknown)=>Promise<Result>>
declare global{interface Window{originalDocs?:()=>Promise<import("../desktop/legacy").OriginalDoc[]>,desk:Bridge}}

declare global{interface Window{saveDocument:(data:{format:'pdf'|'xlsx',title:string,rows:string[][]})=>Promise<string>}}

declare global{interface Window{customerId?:(party:number)=>Promise<string>,bankAccount?:()=>Promise<string>,onScreenLock?:(run:()=>void)=>()=>void}}

declare global{interface Window{printPreview:()=>Promise<Uint8Array>,printers?:()=>Promise<string[]>,printBill?:(job:{printer:string,paper:'A4'|'A5'|'80',height?:number})=>Promise<void>}}

declare global{interface Window{priorEntries?:()=>Promise<PriorEntries|null>}}

declare global{interface Window{reportScreenError?:(stack:string)=>void}}
