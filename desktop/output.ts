import {z} from 'zod'
import {BrowserWindow,dialog} from 'electron'
import {writeFile} from 'node:fs/promises'
import {extname} from 'node:path'


const output=z.strictObject({format:z.enum(['pdf','xlsx']),title:z.string().min(1).max(300),rows:z.array(z.array(z.string().max(8000)).max(20)).max(50000)})
export function printCopy(win:BrowserWindow){
 return win.webContents.printToPDF({preferCSSPageSize:true,printBackground:true,pageSize:'A4'})
}
// Entries that make a file, note or fax would open their own window instead of printing.
export async function paperPrinters(win:BrowserWindow){
 return (await win.webContents.getPrintersAsync()).map(x=>x.name).filter(x=>!/pdf|xps|onenote|\bfax\b|document writer/i.test(x))
}
const job=z.strictObject({printer:z.string().min(1).max(300),paper:z.enum(['A4','A5','80']),height:z.number().int().min(100).max(5000).optional()})
export async function printBill(win:BrowserWindow,data:unknown,patience=45000){
 const {printer,paper,height}=job.parse(data)
 if(!(await paperPrinters(win)).includes(printer))throw Error('Printer unavailable')
 let timer:NodeJS.Timeout|undefined
 try{await new Promise<void>((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('The printer did not answer')),patience)
  // Page margins come from the bill's own page rules, as they do in the preview.
  win.webContents.print({silent:true,deviceName:printer,printBackground:true,pageSize:paper==='80'?{width:80000,height:(height||200)*1000}:paper},(ok,reason)=>ok?resolve():reject(Error(reason||'Print failed')))
 })}finally{clearTimeout(timer)}
}
export async function saveDocument(win:BrowserWindow,data:unknown){
 const {title,format,rows}=output.parse(data)
 const name=title.replace(/[^a-zA-Z0-9 _-]/g,'-').slice(0,90).trim()
 const bytes=format==='pdf'?await printCopy(win):await workbook(rows)
 const result=await dialog.showSaveDialog(win,{title:'Save document',defaultPath:'ShopDesk - '+name+'.'+format,filters:[{name:format.toUpperCase(),extensions:[format]}]})
 if(result.canceled||!result.filePath)return 'Cancelled'
 if(extname(result.filePath).toLowerCase()!=='.'+format)return 'Choose a .'+format+' file.'
 await writeFile(result.filePath,Buffer.from(bytes as ArrayBuffer))
 return 'Saved '+result.filePath
}
export async function workbook(rows:string[][]){
 const {Workbook}=await import('exceljs')
 const book=new Workbook()
 const sheet=book.addWorksheet('ShopDesk',{views:[{state:'frozen',ySplit:2}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}})
 const widths:number[]=[]
 const size=Math.max(2,...rows.map(r=>r.length))
 for(const [i,values] of rows.entries()){
  const header=values.length>1&&values[0]==='#header'
  const cells=header?values.slice(1):values
  const row=sheet.addRow(cells)
  if(cells.length===1)sheet.mergeCells(row.number,1,row.number,size)
  row.eachCell((cell,col)=>{
   const text=String(cell.value)
   const amount=/^([−-]?)₹([0-9,]+[.][0-9]{2})$/.exec(text)
   if(amount&&col>1&&!header&&amount[2].replace(/[^0-9]/g,'').length<=15){
    cell.value=Number(amount[2].replaceAll(',',''))*(amount[1]?-1:1)
    cell.numFmt='"₹"#,##0.00;[Red]-"₹"#,##0.00'
   }
   if(header||i===0){
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF113F34'}}
    cell.font={bold:true,color:{argb:'FFFFFFFF'}}
   }else if(cells.length===1||cells[0]==='Year total')cell.font={bold:true,color:{argb:'FF145743'}}
   cell.alignment={vertical:'middle',wrapText:true}
   if(cells.length>1)widths[col]=Math.max(widths[col]||16,Math.min(44,text.length+4))
  })
  row.height=cells.length===1?Math.max(24,Math.ceil(cells[0].length/(size*12))*18):Math.max(24,...cells.map(x=>Math.ceil(x.length/38)*18))
 }
 for(let i=1;i<=size;i++)sheet.getColumn(i).width=widths[i]||24
 return book.xlsx.writeBuffer()
}
