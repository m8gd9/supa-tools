import {marked} from 'marked';
import DOMPurify from 'dompurify';
type Theme='dark'|'light'|'oled';
export const local=['localhost','127.0.0.1'].includes(location.hostname);
function load(k:string){try{return localStorage.getItem(k)}catch{return null}}
function store(k:string,v:string){try{localStorage.setItem(k,v)}catch{}}
export let lang:'ru'|'en'=load('lang')==='en'?'en':'ru';
export let theme:Theme=load('theme')==='light'?'light':load('theme')==='oled'?'oled':'dark';
export const t=(ru:string,en:string)=>lang==='en'?en:ru;
export function applyTheme(value:Theme){
  theme=value;
  document.documentElement.dataset.theme=theme;
  document.documentElement.style.setProperty('--accent',theme==='light'?'#166774':'#85c8d1');
  document.documentElement.style.setProperty('--danger',theme==='light'?'#b3261e':'#ff7b72');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',theme==='light'?'#f9f9f8':theme==='dark'?'#131416':'#000000');
}
export function setTheme(next:Theme){store('theme',next);applyTheme(next)}
export function setLang(next:'ru'|'en'){store('lang',next);applyTheme(theme);location.reload()}
export async function bootstrap(){applyTheme(theme);document.documentElement.lang=lang}
let timer=0;
export function notify(message:string){
  const el=document.getElementById('notice')!;
  el.hidden=false;el.textContent=message;
  clearTimeout(timer);timer=window.setTimeout(()=>{el.hidden=true},4500);
}
export function markdown(text:string){
  return DOMPurify.sanitize(marked.parse(text,{async:false}),{
    ALLOWED_TAGS:['a','b','i','p','em','strong','blockquote','code','pre','del','h1','h2','h3','h4','h5','h6','br','hr','ul','ol','li','table','thead','tr','th','td','tbody'],
    ALLOWED_ATTR:['href','title'],ALLOW_DATA_ATTR:false,ALLOWED_URI_REGEXP:/^https?:\/\//i
  });
}
