export function QuickArt({index}:{index:number}){
 return <svg className="quick-art" viewBox="0 0 72 68" fill="none" aria-hidden>
 {index===0&&<>
  <defs><linearGradient id="violet" x2=".3" y2="1"><stop stopColor="#a18bff"/><stop offset="1" stopColor="#7250ec"/></linearGradient></defs>
  <g transform="rotate(12 36 34)"><rect x="20" y="12" width="43" height="46" rx="9" fill="#d4c8ff"/><rect x="22" y="13" width="39" height="40" rx="7" fill="#e9e3ff"/></g>
  <g transform="rotate(-10 36 34)"><rect x="8" y="13" width="46" height="46" rx="10" fill="#5737d2"/><rect x="8" y="10" width="46" height="46" rx="10" fill="url(#violet)"/><path d="M16 42 22.5 24h5L34 42h-4.5l-1.2-4h-7L20 42Zm6.3-7.4h5.1l-2.5-7.1Zm13.4-2.2q.3-4.9 6.3-4.9Q48 27.5 48 33v9h-3.8v-1.8c-2.6 3.6-9.3 2.6-9.3-2.1q0-4.7 9.1-4.7v-.6c0-2.7-4.1-2.9-4.5-.4ZM44 36q-5.2 0-5.2 2.1c0 2.5 5.2 1.8 5.2-2.1" fill="white" fillRule="evenodd"/></g>
 </>}
 {index===1&&<>
 <defs><linearGradient id="blue" x2=".8" y2="1"><stop stopColor="#79c6ff"/><stop offset="1" stopColor="#3386f4"/></linearGradient></defs>
 <g transform="rotate(9 36 34)">
 <path d="M12 41V30a24 24 0 0 1 48 0v10" stroke="#3475d7" strokeWidth="7"/>
 <path d="M12 39V28a24 24 0 0 1 48 0v10" stroke="url(#blue)" strokeWidth="7"/>
 <rect x="6" y="31" width="17" height="25" rx="8" fill="#2775df"/><rect x="6" y="30" width="14" height="24" rx="7" fill="url(#blue)"/><path d="M10 42v-5q0-2 2-3" stroke="#b2e1ff" strokeWidth="2.5" strokeLinecap="round"/>
 <rect x="48" y="31" width="17" height="25" rx="8" fill="#2775df"/><rect x="52" y="30" width="14" height="24" rx="7" fill="url(#blue)"/><path d="M56 42v-5q0-2 2-3" stroke="#b2e1ff" strokeWidth="2.5" strokeLinecap="round"/>
 </g>
 </>}
 {index===2&&<>
 <defs><linearGradient id="coral" x2=".8" y2="1"><stop stopColor="#ffbf87"/><stop offset="1" stopColor="#ff8257"/></linearGradient></defs>
 <g transform="rotate(13 36 35)">
 <path d="M36 46v13m-11 0h22M16 25v2a20 20 0 0 0 40 0v-2" stroke="#e96e43" strokeWidth="5.5" strokeLinecap="round"/>
 <rect x="23" y="5" width="26" height="36" rx="13" fill="url(#coral)"/>
 <path d="M24 19h6M24 25h6m12-6h6m-6 6h6" stroke="#fff2d7" strokeWidth="3" strokeLinecap="round"/>
 <path d="M30 12q2-2 5-2" stroke="#ffdcc1" strokeWidth="3" strokeLinecap="round"/>
 </g>
 </>}
 {index===3&&<>
 <g transform="rotate(-7 35 35)">
 <rect x="11" y="11" width="41" height="48" rx="8" fill="#52b599"/>
 <rect x="11" y="8" width="41" height="48" rx="8" fill="#93e6c5"/>
 <rect x="16" y="13" width="31" height="37" rx="5" fill="#f4fff9"/>
 <path d="M22 22h17M22 29h14M22 36h8" stroke="#6ccba6" strokeWidth="3.4" strokeLinecap="round"/>
 </g>
 <g transform="rotate(36 50 32)">
 <rect x="43" y="6" width="14" height="39" rx="4" fill="#239979"/><rect x="43" y="6" width="9" height="39" rx="3" fill="#39bd91"/>
 <path d="M43 44l7 12 7-12z" fill="#f7cf8c"/><path d="M47 51l3 5 3-5Z" fill="#46465c"/><path d="M43 14h14" stroke="#ddfff1" strokeWidth="3"/>
 </g>
 </>}
 </svg>
}
