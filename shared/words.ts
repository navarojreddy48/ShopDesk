const ones=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen']
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety']
const small=(n:number):string=>n<20?ones[n]:tens[Math.floor(n/10)]+(n%10?'-'+ones[n%10]:'')
function whole(n:number):string{
 const out:string[]=[]
 // Above a crore, the crores themselves are counted in words.
 if(n>=10000000){out.push(whole(Math.floor(n/10000000))+' crore');n%=10000000}
 for(const [size,name] of [[100000,'lakh'],[1000,'thousand'],[100,'hundred']] as const)if(n>=size){out.push(small(Math.floor(n/size))+' '+name);n%=size}
 if(n)out.push(small(n))
 return out.join(' ')
}
export function amountInWords(paise:number){
 const n=Math.abs(paise),r=Math.floor(n/100),p=n%100
 const text=(r?'rupees '+whole(r):p?'':'rupees zero')+(p?(r?' and ':'')+small(p)+' paise':'')+' only'
 return (paise<0?'Minus ':'')+text[0].toUpperCase()+text.slice(1)
}
