import {useEffect} from 'react'
import {useApp} from '../app'
import {dateKey} from '../domain/model'
export function Reminders(){
 const {profile:{prefs},time}=useApp()
 useEffect(()=>{
  if(!prefs.reminder||!('Notification' in window)||Notification.permission!=='granted')return
  const d=new Date(time)
  const now=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
  if(now!==prefs.reminder)return
  try{
    if(localStorage.getItem('last-reminder')===dateKey(time))return
    localStorage.setItem('last-reminder',dateKey(time))
    const title='Dayling · 오늘의 영어'
    const options={body:'오늘의 표현을 연습할 시간이에요.',tag:'daily',icon:'./icon-192.png'}
    if('serviceWorker' in navigator&&navigator.serviceWorker.controller){
     void navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,options)).catch(()=>{})
    }else new Notification(title,options)
  }catch{ /* optional notifications */ }
 },[prefs.reminder,time])
 return null
}
