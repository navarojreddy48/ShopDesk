import {archivePage,windowsVault,originalReader,originalDocs} from './legacy'
import {existsSync} from 'node:fs'
import {safeStorage,app,BrowserWindow,ipcMain,dialog,session,shell} from 'electron'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {saveDocument,printCopy} from './output'
import {migration} from './migration'
import {Notice} from './inventory'
import {Store} from './store'
import {errorLog} from './diagnostics'
import {useCatalogue} from './hsn2026'
import type {Command} from '../shared/types'
let store:Store|undefined,main:BrowserWindow|undefined
const log=errorLog(join(app.getPath('userData'),'errors.log'))
process.on('unhandledRejection',e=>log('unhandledRejection',e))
app.on('second-instance',()=>{if(main?.isMinimized())main.restore();main?.focus()})
if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(async()=>{
 const workspace=join(app.getPath('userData'),'workspace.sqlite')
 const archive=join(app.getPath('userData'),'legacy.sqlite')
 const catalogue=join(app.getPath('userData'),'hsn-catalogue.json')
 if(app.isPackaged){app.setAppUserModelId('com.shopdesk.desktop');useCatalogue(catalogue)}
 const db=store=new Store(workspace,safeStorage,log)
 db.openLocal()
 const url=pathToFileURL(join(app.getAppPath(),'dist','index.html')).href
 session.defaultSession.setPermissionRequestHandler((_wc,_p,done)=>done(false))
 session.defaultSession.setPermissionCheckHandler(()=>false)
 const win=new BrowserWindow({width:1180,height:800,minWidth:810,minHeight:620,autoHideMenuBar:true,backgroundColor:'#ffffff',webPreferences:{preload:join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false}})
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
 const keys:Command[]=['status','login','setup','logout','settings','access','password','business','year','backup','backupKey','preview','restore','check','folder','external','scan','cancel','product','lot','move','party','opening','openYear','purchase','billCopy','sale','settle','cash','tax','master']
 for(const key of keys)ipcMain.handle('desk:'+key,async(e,data)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==url)throw Error('Invalid sender')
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
 const timer=setInterval(()=>{try{db.recovery.due()}catch(e){log('scheduled backup',e)}},60000)
 win.on('closed',()=>clearInterval(timer))
 await win.loadURL(url)
}).catch(e=>{log('startup',e);dialog.showErrorBox('ShopDesk','Workspace could not open. Nothing was changed.\n\nRecords: '+join(app.getPath('userData'),'workspace.sqlite')+'\nBackups: workspace.sqlite.backups in the same folder\nDetails: errors.log in the same folder\n\nCopy this whole folder to another drive before trying again.');app.quit()})
app.on('window-all-closed',()=>app.quit())
app.on('will-quit',()=>store?.close())
