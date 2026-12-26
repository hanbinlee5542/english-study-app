export type Channel='check'|'beta'
export type Release={id:string,scope:'intro'|'all',app:string,content:string,commit:string}
export type Permission={allowed:true,admin:boolean,channel:Channel,user:string,session:string,now:number,release:Release|null}

export const stableVersion=(s:string)=>/^v[1-9]\d{0,5}\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/.test(s)
const text=(value:unknown)=>typeof value==='string'&&/^[0-9A-Za-z._-]{1,70}$/.test(value)
export function releaseShape(v:unknown):v is Release{
 const data=v as Release
 return !!data&&typeof data.id==='string'&&/^[a-f0-9]{64}$/.test(data.id)&&(data.scope==='intro'||data.scope==='all')&&
   text(data.app)&&text(data.content)&&typeof data.commit==='string'&&/^[a-f0-9]{40}$/.test(data.commit)
}
export function sameRelease(a:Release,b:Release){
 return a.id===b.id&&a.scope===b.scope&&a.app===b.app&&a.content===b.content&&a.commit===b.commit
}
export function permissionShape(v:unknown,channel:Channel):v is Permission{
 const data=v as Permission
 const id=(value:string)=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)
 return !!data&&data.allowed===true&&typeof data.admin==='boolean'&&(!data.admin||channel==='beta')&&
  data.channel===channel&&id(data.user)&&id(data.session)&&Number.isSafeInteger(data.now)&&data.now>0&&
  (data.release===null||releaseShape(data.release))
}
