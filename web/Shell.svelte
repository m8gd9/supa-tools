<script lang="ts">
  import {theme,lang,setTheme,setLang,t} from '../shared/client.ts';
  import Tools from './tools.svelte';
  let Page:any=Tools;
</script>
<header class="top">
  <div class="bar">
    <a class="brand" href="/">supa<span>tools</span></a>
    <div class="row">
      <button class="pill" onclick={()=>setTheme(theme==='dark'?'light':theme==='light'?'oled':'dark')} aria-label={t('Тема','Theme')}>{theme}</button>
      <button class="pill" onclick={()=>setLang(lang==='ru'?'en':'ru')} aria-label={t('Язык','Language')}>{lang==='ru'?'RU':'EN'}</button>
    </div>
  </div>
</header>
<main>
  <Page/>
</main>
<footer>
  <span>supa-tools</span>
  <span>{t('Данные обрабатываются в браузере','Data stays in your browser')}</span>
</footer>
<style>
  :global(body){margin:0}
  .top{border-bottom:1px solid var(--border)}
  .bar,.row,footer{display:flex;align-items:center}
  .bar,footer{max-width:1160px;margin:auto;padding:0 24px;min-height:62px;justify-content:space-between;gap:12px}
  .brand{color:var(--text);font-size:20px;letter-spacing:-.055em;font-weight:650;text-decoration:none}
  .brand span{color:var(--accent)}
  .row{gap:8px}
  .pill{min-height:38px;padding:0 12px;border-radius:10px;text-transform:uppercase;font-size:12px;letter-spacing:.04em}
  main{flex:1;margin:0 auto;width:min(100%,1160px);padding:32px 24px 64px}
  footer{width:100%;font-size:13px;color:var(--muted);border-top:1px solid var(--border)}
  @media(max-width:600px){main{padding:22px 14px 48px}.bar,footer{padding:0 14px}}
</style>
