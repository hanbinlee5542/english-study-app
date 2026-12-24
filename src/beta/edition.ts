// Set only by the isolated release builder. No URL, preference or backup
// selects the release being served.
export const betaBuild=import.meta.env.DAYLING_SCOPE==='intro'||import.meta.env.DAYLING_SCOPE==='all'
export const introBuild=import.meta.env.DAYLING_SCOPE==='intro'
export const gradeLimit=introBuild?2:6
export const ceilingNotice='베타에서 확인할 수 있는 최고 수준은 A2예요.'
