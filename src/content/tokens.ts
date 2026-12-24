import {measureModifier} from '../domain/quantities'

export function tokensOf(text:string){
 return text.trim().split(/\s+/).map(raw=>{
   const word=raw.replaceAll('’',"'")
   if(/^\D{0,2}\d/.test(word)){
    const number=word.replace(/^[("“']+/,'').replace(/[^a-z]+$/i,'')
    if(measureModifier(number)||/^\d{1,3}0s$/.test(number))return number
   }
   return word.replace(/^[^a-zA-ZÀ-ÿ]+|[^a-zA-ZÀ-ÿ]+$/g,'')
 })
}
