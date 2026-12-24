import {archivePage,windowsVault,originalReader,originalDocs} from './legacy'
import {existsSync} from 'node:fs'
import {safeStorage,app,BrowserWindow,ipcMain,dialog,session,shell,powerMonitor} from 'electron'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {saveDocument,printCopy,paperPrinters,printBill} from './output'
import {migration} from './migration'
import {Notice} from './inventory'
import {Store} from './store'
import {errorLog} from './diagnostics'
import {useCatalogue} from './hsn2026'
import {diskEncryption,sameDisk} from './machine'
import {offsiteCopier} from './offsiteCopier'
import {goBack} from './upgrades'
import {supportReport} from './support'
import type {Command,Result} from '../shared/types'
let store:Store|undefined,main:BrowserWindow|undefined
const logFile=join(app.getPath('userData'),'errors.log'),log=errorLog(logFile)
process.on('unhandledRejection',e=>log('unhandledRejection',e))
app.on('second-instance',()=>{if(main?.isMinimized())main.restore();main?.focus()})
if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(async()=>{
 const workspace=join(app.getPath('userData'),'workspace.sqlite')
 const archive=join(app.getPath('userData'),'legacy.sqlite')
 const catalogue=join(app.getPath('userData'),'hsn-catalogue.json')
 if(app.isPackaged){app.setAppUserModelId('com.shopdesk.desktop');useCatalogue(catalogue)}
 const db=store=new Store(workspace,safeStorage,log,app.getVersion())
 db.openLocal()
 const offsite=offsiteCopier(db,log)
 void diskEncryption(workspace).then(x=>{db.machine.encryption=x})
 const url=pathToFileURL(join(app.getAppPath(),'dist','index.html')).href
 session.defaultSession.setPermissionRequestHandler((_wc,_p,done)=>done(false))
 session.defaultSession.setPermissionCheckHandler(()=>false)
 const win=new BrowserWindow({width:1180,height:800,minWidth:1000,minHeight:600,autoHideMenuBar:true,backgroundColor:'#ffffff',webPreferences:{preload:join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false}})
 main=win
 win.removeMenu()
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 // Only the error screen's reload may navigate, and only to the packaged page.
 win.webContents.on('will-navigate',e=>{if(e.url!==url)e.preventDefault()})
 win.webContents.on('render-process-gone',(_e,details)=>{
  log('render-process-gone '+details.reason,undefined)
  if(details.reason!=='clean-exit'&&!win.isDestroyed()){
   dialog.showMessageBoxSync(win,{type:'warning',title:'ShopDesk',message:'The screen stopped responding and will reload.',detail:'Posted records are safe. Check the latest entry before repeating it.'})
   void win.loadURL(url)
  }
 })
 ipcMain.on('desk:screenError',(e,stack)=>{
  if(e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame&&typeof stack==='string')log('screen',{name:'RenderError',stack:stack.slice(0,4000)})
 })
 let cachedKey='',wrapped=''
 const cache={...windowsVault,decryptString:(b:Buffer)=>{
  if(!cachedKey||wrapped!==b.toString('base64')){
   cachedKey=windowsVault.decryptString(b);wrapped=b.toString('base64')
  }
  return cachedKey
 }}
 ipcMain.on('desk:draft',(e,scope,request,data)=>{
  try{
   if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url)throw Error()
   e.returnValue=db.entryDraft(scope,request,data)
  }catch{e.returnValue=null}
 })
 ipcMain.handle('desk:whatsapp',async(e,phone,text)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Access denied')
  if(typeof phone!=='string'||!/^\d{8,15}$/.test(phone)||typeof text!=='string'||text.length>1000)throw Error('Check message')
  await shell.openExternal('https://wa.me/'+phone+'?text='+encodeURIComponent(text))
 })
 ipcMain.handle('desk:customerId',(e,id)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!Number.isSafeInteger(id))throw Error('Access denied.')
  const view=db.dispatch('status').view
  if(!view.me||!view.book?.people.some(p=>p.id===id&&p.kind!=='Supplier'))throw Error('Select a customer.')
  return db.recovery.readId(id)
 })
 ipcMain.handle('desk:bankAccount',e=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Access denied.')
  // Only when the owner chose to print bank details on invoices.
  return db.dispatch('status').view.preferences?.invoice?.bank?db.recovery.readBank():''
 })
 ipcMain.handle('desk:originals',e=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url)throw Error('Invalid sender')
  const {view}=db.dispatch('status')
  if(!view.me||!view.profile?.active||!view.masters?.details.some(d=>d.period===view.profile!.active))return []
  const reader=originalReader(archive,db.workspaceId(),cache)
  try{return originalDocs(reader,view.profile.active)}finally{reader.close()}
 })
 ipcMain.handle('desk:legacy',(e,input)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  if(!existsSync(archive))return null
  return archivePage(archive,db.workspaceId(),cache,input)
 })
 ipcMain.handle('desk:priorEntries',e=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  return db.priorEntries()
 })
 ipcMain.handle('desk:printPreview',async(e)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  return printCopy(win)
 })
 ipcMain.handle('desk:printers',async e=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  return paperPrinters(win)
 })
 ipcMain.handle('desk:printBill',async(e,job)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  try{await printBill(win,job)}catch(error){log('print',error);throw Error('Printing failed.')}
 })
 ipcMain.handle('desk:output',async(e,data)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  return saveDocument(win,data)
 })
 ipcMain.handle('desk:migration',async e=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url||!db.signedIn())throw Error('Sign in first.')
  const selected=await dialog.showOpenDialog(win,{title:'Preview one legacy financial year',properties:['openDirectory']})
  if(selected.canceled)return {}
  const {view}=db.dispatch('status')
  if(!view.me)return {error:'Sign in first.'}
  try{return {preview:migration(selected.filePaths[0],view)}}
  catch(err){return {error:err instanceof Notice?err.message:'Cannot read this folder. Choose an extracted legacy year.'}}
 })
 // Lock when nobody has used this PC for a while, or when Windows itself is locked.
 const hold=(reason:string)=>{if(db.hold(reason)&&!win.isDestroyed())win.webContents.send('desk:held')}
 powerMonitor.on('lock-screen',()=>{if(db.idleMinutes())hold('Screen locked with Windows')})
 powerMonitor.on('suspend',()=>{if(db.idleMinutes())hold('Screen locked before sleep')})
 const idle=setInterval(()=>{
  try{
   const minutes=db.signedIn()?db.idleMinutes():0
   if(minutes&&powerMonitor.getSystemIdleTime()>=minutes*60)hold('Screen locked after '+minutes+' idle minutes')
  }catch(e){log('idle lock',e)}
 },15000)
 const failure=(e:unknown,text:string):Result=>{
  if(!(e instanceof Notice))log('request',e)
  return {...db.dispatch('status'),error:e instanceof Notice?e.message:text}
 }
 async function backupNow():Promise<Result>{
  if(!db.signedIn())return {...db.dispatch('status'),error:'Sign in first.'}
  try{await db.recovery.saveInBackground('manual');return db.dispatch('status')}
  catch(e){
   if(e instanceof Notice&&e.cause)log('backup',e.cause)
   return failure(e,'Backup failed. Check available disk space and folder permissions.')
  }
 }
 async function offsiteRequest(data:unknown):Promise<Result>{
  const action=(data as {action?:string}|undefined)?.action
  if(!db.signedIn())return {...db.dispatch('status'),error:'Sign in first.'}
  if(action==='stop'){db.saveOffsite(undefined,'Off-PC copies stopped');return db.dispatch('status')}
  if(db.dispatch('status').view.backupLock?.state!=='ready')return {...db.dispatch('status'),error:'Set a backup password first. Off-PC copies are made only with that protection.'}
  if(action==='choose'){
   const chosen=await dialog.showOpenDialog(win,{title:'Choose a USB drive or folder for daily copies',properties:['openDirectory','createDirectory']})
   if(chosen.canceled||!db.signedIn())return db.dispatch('status')
   db.saveOffsite({folder:chosen.filePaths[0],sameDisk:await sameDisk(workspace,chosen.filePaths[0]),set:new Date().toISOString()},'Off-PC copy folder chosen')
  }
  try{await db.recovery.saveInBackground('manual');await offsite.copy(true);return {...db.dispatch('status'),notice:'Off-PC copy made and verified.'}}
  catch(e){return failure(e,'The off-PC copy could not be made. Check that the drive is connected and has free space.')}
 }
 async function supportFile():Promise<Result>{
  if(!db.signedIn())return {...db.dispatch('status'),error:'Sign in first.'}
  const text=supportReport(db,logFile,{app:app.getVersion(),electron:process.versions.electron},win.getContentSize().join(' × '))
  const chosen=await dialog.showSaveDialog(win,{title:'Save support file',defaultPath:'ShopDesk support '+new Date().toISOString().slice(0,10)+'.txt',filters:[{name:'Text',extensions:['txt']}]})
  if(chosen.canceled||!chosen.filePath)return db.dispatch('status')
  try{await writeFile(chosen.filePath,text);return {...db.dispatch('status'),notice:'Saved '+chosen.filePath}}
  catch(e){return failure(e,'Could not save the support file. Choose another folder.')}
 }
 function returnToPrevious(data:unknown):Result{
  const a=data as {file?:string,password?:string,confirm?:string}|undefined
  try{
   if(a?.confirm!=='GO BACK'||db.recovery.busy)throw new Notice('Type GO BACK to confirm. If a backup is running, wait for it to finish.')
   db.confirmOwner(a.password)
   if(!db.dispatch('status').view.preferences?.upgrades.some(x=>x.file===a.file))throw new Notice('This copy is no longer available.')
   db.note('Returned to the copy made before an upgrade')
  }catch(e){return failure(e,'Check the password and try again.')}
  const {view}=db.dispatch('status')
  db.close();store=undefined
  try{
   const {aside,kept,shown}=goBack(workspace,a!.file!)
   dialog.showMessageBoxSync(win,{type:'info',title:'ShopDesk',message:'The earlier database is back in place.',detail:'ShopDesk will now close. Install the earlier ShopDesk version before opening it again.\n\nThe newer database was kept as:\n'+aside+(shown.length?'\n\nLast numbers already used:\n'+shown.join('\n')+(kept?'\nShopDesk will continue after these.':'\nWrite these down. The earlier version may repeat them, so do not issue a bill with a number at or below these.'):'')})
  }catch(e){
   log('rollback',e)
   dialog.showErrorBox('ShopDesk','The earlier database could not be put back. Your current records were not changed.')
  }
  app.quit()
  return {view}
 }
 const requests:Partial<Record<Command,(data:unknown)=>Result|Promise<Result>>>={backup:backupNow,offsite:offsiteRequest,diagnostics:supportFile,rollback:returnToPrevious}
 const keys:Command[]=['lock','unlock','preferences','books','numbers','official','eraseIds','openings','offsite','rollback','diagnostics','status','login','setup','logout','settings','access','password','business','year','backup','backupKey','preview','restore','check','folder','external','scan','cancel','product','lot','move','party','opening','openYear','purchase','billCopy','sale','settle','cash','tax','master']
 for(const key of keys)ipcMain.handle('desk:'+key,async(e,data)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url)throw Error('Invalid sender')
  if(requests[key])return requests[key](data)
  if(key==='folder'||key==='external'||key==='scan'){
   const {view}=db.dispatch('status')
   if(!view.me&&!(view.first&&key==='external'))return {view,error:'Sign in first.'}
   if(key==='folder'){
    const error=await shell.openPath(db.recovery.folder)
    return {view,error:error?'Create a backup before opening this folder.':undefined}
   }
   const chosen=await dialog.showOpenDialog(win,key==='scan'?{title:'Select one extracted year folder',properties:['openDirectory']}:{title:'Choose a ShopDesk backup',properties:['openFile'],filters:[{name:'ShopDesk backup',extensions:['shopdesk']}]})
   if(chosen.canceled)return db.dispatch('cancel')
   return db.dispatch(key,data,chosen.filePaths[0])
  }
  if(key==='logout'){cachedKey='';wrapped=''}
  const result=db.dispatch(key,data)
  if((key==='status'||key==='login')&&result.view.me&&existsSync(archive)&&(!app.isPackaged||existsSync(catalogue))){
   try{
    if(db.reconcileHsn(()=>originalReader(archive,db.workspaceId(),cache)))return db.dispatch('status')
   }catch{return {...result,error:'HSN sync failed. No HSN changes saved. Check the original archive and backup folder.'}}
  }
  return result
 })
 const timer=setInterval(()=>{
  void (async()=>{
   if(!store)return
   try{await db.recovery.dueInBackground()}catch(e){log('scheduled backup',e)}
   try{await offsite.copy()}catch{/* Shown on the dashboard and retried. */}
  })()
 },60000)
 win.on('closed',()=>{clearInterval(timer);clearInterval(idle)})
 await win.loadURL(url)
}).catch(e=>{log('startup',e);dialog.showErrorBox('ShopDesk','Workspace could not open. Nothing was changed.\n\nRecords: '+join(app.getPath('userData'),'workspace.sqlite')+'\nBackups: workspace.sqlite.backups in the same folder\nDetails: errors.log in the same folder\n\nCopy this whole folder to another drive before trying again.');app.quit()})
app.on('window-all-closed',()=>app.quit())
app.on('will-quit',()=>store?.close())
