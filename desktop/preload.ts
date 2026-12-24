import {contextBridge,ipcRenderer} from 'electron'
import type {Bridge,Command} from '../shared/types'
const call=(key:Command)=>(data?:unknown)=>ipcRenderer.invoke('desk:'+key,data)
const bridge:Bridge={status:call('status'),login:call('login'),setup:call('setup'),logout:call('logout'),access:call('access'),password:call('password'),settings:call('settings'),business:call('business'),year:call('year'),backup:call('backup'),backupKey:call('backupKey'),preview:call('preview'),restore:call('restore'),check:call('check'),folder:call('folder'),external:call('external'),scan:call('scan'),cancel:call('cancel'),product:call('product'),lot:call('lot'),move:call('move'),party:call('party'),opening:call('opening'),openYear:call('openYear'),purchase:call('purchase'),billCopy:call('billCopy'),sale:call('sale'),master:call('master'),tax:call('tax'),cash:call('cash'),settle:call('settle'),lock:call('lock'),unlock:call('unlock'),preferences:call('preferences'),books:call('books'),numbers:call('numbers'),official:call('official'),eraseIds:call('eraseIds'),openings:call('openings'),offsite:call('offsite'),rollback:call('rollback'),diagnostics:call('diagnostics')}
contextBridge.exposeInMainWorld('desk',bridge)

contextBridge.exposeInMainWorld('saveDocument',(data:unknown)=>ipcRenderer.invoke('desk:output',data))

contextBridge.exposeInMainWorld('previewLegacy',()=>ipcRenderer.invoke('desk:migration'))

contextBridge.exposeInMainWorld('legacyRecords',(query:unknown)=>ipcRenderer.invoke('desk:legacy',query))

contextBridge.exposeInMainWorld('originalDocs',()=>ipcRenderer.invoke('desk:originals'))

contextBridge.exposeInMainWorld('customerId',(id:number)=>ipcRenderer.invoke('desk:customerId',id))

contextBridge.exposeInMainWorld('bankAccount',()=>ipcRenderer.invoke('desk:bankAccount'))

contextBridge.exposeInMainWorld('priorEntries',()=>ipcRenderer.invoke('desk:priorEntries'))

contextBridge.exposeInMainWorld('printPreview',()=>ipcRenderer.invoke('desk:printPreview'))

contextBridge.exposeInMainWorld('printers',()=>ipcRenderer.invoke('desk:printers'))

contextBridge.exposeInMainWorld('printBill',(job:unknown)=>ipcRenderer.invoke('desk:printBill',job))

contextBridge.exposeInMainWorld('entryDraft',(scope:string,request:string,data?:string)=>ipcRenderer.sendSync('desk:draft',scope,request,data))

contextBridge.exposeInMainWorld('whatsappDraft',(phone:string,text:string)=>ipcRenderer.invoke('desk:whatsapp',phone,text))

contextBridge.exposeInMainWorld('onScreenLock',(run:()=>void)=>{const f=()=>run();ipcRenderer.on('desk:held',f);return ()=>{ipcRenderer.removeListener('desk:held',f)}})

contextBridge.exposeInMainWorld('reportScreenError',(stack:string)=>ipcRenderer.send('desk:screenError',stack))
