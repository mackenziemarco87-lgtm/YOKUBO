/* Website chat is only available after the server enables production access. */
(() => {
  const script = document.currentScript;
  const id = script?.getAttribute('data-agent');
  if (!script || !id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
  const endpoint = new URL('/api/live-website-chat', script.src);
  endpoint.searchParams.set('id', id);
  const host = document.createElement('div'); host.style.zIndex = '2147483000';
  const root = host.attachShadow({mode:'closed'});
  const style = document.createElement('style');
  style.textContent = `:host{all:initial;font-family:system-ui,sans-serif}.launch,.send{border:0;border-radius:20px;padding:12px 16px;background:var(--accent);color:white;cursor:pointer;font:600 14px system-ui}.launch{position:fixed;right:20px;bottom:20px}.panel{position:fixed;right:20px;bottom:20px;width:min(340px,calc(100vw - 40px));max-height:calc(100vh - 40px);display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:white;box-shadow:0 12px 40px #0004;color:#163332}.head{display:flex;justify-content:space-between;padding:14px;background:var(--accent);color:white}.close{border:0;background:transparent;color:white;font-size:22px;cursor:pointer}.notice{margin:0;padding:8px 12px;background:#eef5f3;color:#385751;font:11px system-ui}.messages{height:240px;min-height:60px;overflow:auto;padding:12px;background:#f7faf9}.bubble{max-width:85%;padding:10px;border-radius:10px;background:#e4efed;color:#173c36;font-size:13px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}.user{margin-left:auto;background:#d0eeea}.form{display:flex;gap:6px;padding:10px}.form input{min-width:0;flex:1;padding:10px;border:1px solid #bacdcc;border-radius:8px}.error{padding:0 10px;color:#a52c3b;font-size:12px}.reset{border:0;background:white;color:#245e70;cursor:pointer;padding:0 10px 12px}[hidden]{display:none!important}@media(max-width:480px){.panel{left:10px;right:10px;bottom:10px;width:auto}}`;
  root.appendChild(style);
  const launch = document.createElement('button'); launch.className='launch'; launch.type='button'; launch.textContent='Chat with us';
  const panel = document.createElement('section'); panel.className='panel'; panel.hidden=true; panel.setAttribute('aria-label','Website chat');
  const head = document.createElement('div'); head.className='head';
  const title = document.createElement('strong');
  const close = document.createElement('button'); close.type='button'; close.className='close'; close.textContent='×'; close.setAttribute('aria-label','Close chat'); head.append(title,close);
  const notice = document.createElement('p'); notice.className='notice'; notice.textContent='AI chat. Your messages are sent to an AI provider to generate replies. Please do not share sensitive information.';
  const messages = document.createElement('div'); messages.className='messages'; messages.setAttribute('aria-live','polite');
  const error = document.createElement('p'); error.className='error'; error.setAttribute('role','alert');
  const form = document.createElement('form'); form.className='form';
  const input = document.createElement('input'); input.maxLength=1000; input.required=true; input.placeholder='Type a message…'; input.setAttribute('aria-label','Your message');
  const send = document.createElement('button'); send.type='submit'; send.className='send'; send.textContent='Send'; form.append(input,send);
  const reset = document.createElement('button'); reset.type='button'; reset.className='reset'; reset.textContent='Start a new conversation';
  panel.append(head,notice,messages,error,form,reset); root.append(launch,panel);
  const history=[]; let greeting='';
  const add=(text,role)=>{const p=document.createElement('p'); p.className=`bubble ${role}`; p.textContent=text; messages.appendChild(p); messages.scrollTop=messages.scrollHeight;};
  launch.addEventListener('click',()=>{panel.hidden=false;launch.hidden=true;input.focus();});
  close.addEventListener('click',()=>{panel.hidden=true;launch.hidden=false;launch.focus();});
  reset.addEventListener('click',()=>{if(send.disabled)return;history.length=0;messages.replaceChildren();error.textContent='';input.value='';if(greeting)add(greeting,'assistant');input.focus();});
  form.addEventListener('submit',async event=>{
    event.preventDefault(); const question=input.value.trim(); if(!question || send.disabled)return;
    send.disabled=true; input.disabled=true; reset.disabled=true; error.textContent='';
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},credentials:'omit',body:JSON.stringify({message:question,history:history.slice(-4)})});
      const data=await response.json(); if(!response.ok || typeof data.reply!=='string') throw new Error('Chat is unavailable. Please try again later.');
      add(question,'user'); add(data.reply,'assistant'); history.push({role:'user',content:question},{role:'assistant',content:data.reply.slice(0,1200)}); if(history.length>4) history.splice(0,history.length-4); input.value='';
    } catch {error.textContent='Chat is unavailable. Please try again later.';}
    finally {send.disabled=false;input.disabled=false;reset.disabled=false;input.focus();}
  });
  fetch(endpoint,{credentials:'omit'}).then(response=>{if(!response.ok)throw new Error();return response.json();}).then(data=>{
    if(typeof data.name!=='string' || typeof data.greeting!=='string' || !['#087e83','#3158a6','#7746a1','#324c42'].includes(data.color)) throw new Error();
    host.style.setProperty('--accent',data.color); title.textContent=data.name; greeting=data.greeting; add(greeting,'assistant'); document.body.appendChild(host);
  }).catch(()=>{});
})();
