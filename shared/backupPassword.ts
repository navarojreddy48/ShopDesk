const common=['password','passw0rd','shopdesk','backup','billing','welcome','admin','owner','qwertyuiop','qwerty','asdfgh','zxcvbn','iloveyou','abcdefghijklmnopqrstuvwxyz','abcdef','abcd','01234567890','1234567890','123456','1234','0987654321','987654321','654321','4321']
// Returns what is wrong with a proposed backup password, or nothing when it is strong enough.
export function backupPasswordProblem(value:string,known:string[]=[]){
 if(value!==value.trim())return 'Remove the space at the start or end of the backup password.'
 if(value.length<12)return 'Use at least 12 characters for the backup password.'
 if(value.length>128)return 'Use at most 128 characters for the backup password.'
 if(/^[\d\s./-]+$/.test(value))return 'Add some letters or words. Numbers alone, such as a phone number, are easy to guess.'
 let rest=value.toLowerCase()
 for(const word of [...known.flatMap(x=>[x,...x.split(/\s+/)]).map(x=>x.toLowerCase().trim()).filter(x=>x.length>=4).sort((a,b)=>b.length-a.length),...common])rest=rest.split(word).join('')
 rest=rest.replace(/(.)\1+/g,'$1')
 if(rest.length<8||new Set(rest).size<6)return 'This backup password is too easy to guess. Use several unrelated words, or choose Suggest one.'
 return ''
}
// Five groups of four from 31 characters that are hard to misread: about 99 bits.
export function suggestBackupPassword(){
 const letters='abcdefghjkmnpqrstuvwxyz23456789'
 let out=''
 while(out.length<20)for(const b of globalThis.crypto.getRandomValues(new Uint8Array(32)))if(b<248&&out.length<20)out+=letters[b%31]
 return out.match(/.{4}/g)!.join('-')
}
