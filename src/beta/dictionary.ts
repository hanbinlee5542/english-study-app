// Both sides apply the same allowlist. Don't extract a word from a longer
// answer, URL, address, number or note and forward a misleading fragment.
export function dictionaryTerm(value:unknown):value is string{
 if(typeof value!=='string'||value.length>40||!/^[A-Za-z]+(?:['-][A-Za-z]+)*(?: [A-Za-z]+(?:['-][A-Za-z]+)*){0,3}$/.test(value))return false
 if(/^(?:my name|i am|i'm|call me|my email|my address|my phone|password|passcode|secret key) /i.test(value))return false
 return !/^[A-Z][a-z]+(?: [A-Z][a-z]+)+$/.test(value)
}
export type DictionaryReply=
 | {kind:'found',meanings:string[]}
 | {kind:'missing'|'offline'|'unavailable'|'limited'|'quota'|'error'|'restricted'}
