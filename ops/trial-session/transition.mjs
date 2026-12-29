import {testerAttempts} from '../../scripts/beta-first.ts'
import {requireThat} from './vault.mjs'

// Keep all existing gate predicates. Also bind the short-lived SQL to the
// actual QA seat and server counts, in the same conditional update.
export function guarded(sql,db){
 const marker=' returning singleton'
 const pieces=sql.split(marker)
 const checked=Date.parse(db.at_time),granted=Date.parse(db.granted)
 requireThat(pieces.length===2&&pieces[0].includes('where singleton and ')&&
  [checked,granted,db.attempts,db.generation,db.friends].every(n=>Number.isSafeInteger(n)&&n>=0),'snapshot')
 const [set,filter]=pieces[0].split('where singleton and ')
 requireThat(filter&&!set.includes('where singleton'),'snapshot')
 return set+'where singleton and ('+filter+')'+`
  and clock_timestamp() <= to_timestamp(${checked}/1000.0) + interval '10 minutes'
  and ${testerAttempts}=${db.attempts}
  and (select count(*) from dayling_private.beta_people where kind='trial' and revoked_at is null)=1
  and exists(select from dayling_private.beta_people where kind='trial' and revoked_at is null
    and personal_id is not null and generation=${db.generation}
    and floor(extract(epoch from granted_at)*1000)::bigint=${granted})
  and (select count(*) from dayling_private.beta_people where kind='friend' and revoked_at is null)=${db.friends}
  and not exists(select from dayling_private.beta_messages where status in ('failed','limited')
    and requested>=clock_timestamp()-interval '24 hours')`+marker+pieces[1]
}
