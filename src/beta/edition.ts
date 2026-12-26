// Set only by the isolated release builder. No URL, preference or backup
// selects the release being served.
declare const __DAYLING_SCOPE__: 'intro'|'all'|undefined
const scope=typeof __DAYLING_SCOPE__==='undefined'?undefined:__DAYLING_SCOPE__
export const betaBuild=scope==='intro'||scope==='all'
export const introBuild=scope==='intro'
export const gradeLimit=introBuild?2:6
