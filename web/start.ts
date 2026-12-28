import {mount} from 'svelte';
import {bootstrap} from '../shared/client.ts';
import Shell from './Shell.svelte';
const loading=document.getElementById('loading')!;
async function start(){
  await bootstrap();
  mount(Shell,{target:document.getElementById('root')!});
  loading.remove();
}
start().catch(()=>{
  loading.textContent='Не удалось открыть приложение / Could not load the app';
});
