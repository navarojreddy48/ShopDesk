import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {existsSync,mkdirSync,copyFileSync,constants} from 'node:fs'
import {importLegacy,windowsVault} from './legacy'
const home=join(process.env.APPDATA!,'shopdesk')
const project=join(__dirname,'..','..')
const source=join(project,'..','Fertilizer Shop')
const archive=join(home,'legacy.sqlite')
const local=new DatabaseSync(join(home,'workspace.sqlite'),{readOnly:true})
const scope=String(local.prepare('SELECT identity FROM profile WHERE id=1').get()!.identity)
local.close()
const summary=importLegacy(source,archive,scope,windowsVault)
console.log('Primary verified',summary)
const folder=join(project,'legacy-data')
mkdirSync(folder,{recursive:true})
const copy=join(folder,'legacy.sqlite')
if(!existsSync(copy))copyFileSync(archive,copy,constants.COPYFILE_EXCL)
console.log('Backup verified',importLegacy(source,copy,scope,windowsVault))
