import {expect,it} from 'vitest'
import {isolatedReading} from '../scripts/isolated-reading'

it('V01 uses the same improved solo reading with vocabulary and sentence-token inputs',()=>{
 for(const key of ['en:approve','en:Approve']){
  for(const source of ['ipa:əˈpɹuv','us2:əˈpɹuv.'])expect(isolatedReading(key,source)).toBe('en:Approve.')
 }
 expect(isolatedReading('en:thigh','ipa:θaɪ')).toBe('en-F5:Thigh.')
 expect(isolatedReading('en:thigh','us2:ˈθaɪ.')).toBe('en-F5:Thigh.')
 expect(isolatedReading('en:sigh','ipa:saɪ')).toBe('ipa:saɪ')
 expect(isolatedReading('en:steak','ipa:steɪk')).toBe('en-F2:Stake.')
})
it('V01 only changes the intended spelling and pronunciation',()=>{
 expect(isolatedReading('en:live|lɪv','ipa:lɪv')).toBe('ipa3:lɪv')
 expect(isolatedReading('en:live|laɪv','ipa:laɪv')).toBe('ipa3:laɪv')
 for(const [key,src] of [
  ['en:approve','ipa:əˈpɹuvz'],['en:approve it','us2:əˈpɹuv ɪt.'],['en:Approve it','us2:əˈpɹuv.'],
  ['en:steppe','ipa:stɛp'],['en:steel','ipa:stil'],['en:stair','ipa:stɛɹ'],
  ['ko:approve','ipa:əˈpɹuv'],['ko:승인하다','ko-short:승인하다'],['en:approved','us2:əˈpɹuvd.']
 ])expect(isolatedReading(key,src)).toBe(src)
})
