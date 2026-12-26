'use client';
import {useState} from 'react';
import {manageLiveWebsiteChat,saveWebsiteOrigin} from './actions';

export function LiveWebsiteSetup({workspaceId,agentId,origin,initialId,initialEnabled,publicOrigin}:{workspaceId:string;agentId:string;origin:string|null;initialId:string|null;initialEnabled:boolean;publicOrigin:string}) {
  const [address,setAddress]=useState(origin||''); const [saved,setSaved]=useState(origin||'');
  const [publicId,setPublicId]=useState(initialId); const [enabled,setEnabled]=useState(initialEnabled);
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  async function save(event:React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {const result=await saveWebsiteOrigin(workspaceId,agentId,address); if(result.error)setMessage(result.error); else {setSaved(address.trim());setMessage('Website address saved.');}}
    catch {setMessage('Could not save your website address.');} finally {setBusy(false);}
  }
  async function toggle() {
    setBusy(true);setMessage('');
    try {const result=await manageLiveWebsiteChat(workspaceId,agentId,!enabled); if(result.error)setMessage(result.error); else {setPublicId(result.publicId||null);setEnabled(result.enabled===true);setMessage(result.enabled?'Website chat enabled.':'Website chat disabled.');}}
    catch {setMessage('Could not update website chat.');} finally {setBusy(false);}
  }
  const code=publicId?`<script src="${publicOrigin}/live-website-chat.js" data-agent="${publicId}" async></script>`:'';
  return <div className="website-preview-settings"><h2>Website chat</h2><p>Choose the exact HTTPS website where your assistant will appear.</p>
    <form className="workspace-create-form" onSubmit={save}><label>Website address<input type="url" required value={address} onChange={event=>setAddress(event.target.value)} placeholder="https://example.com" /></label><button className="workspace-action" type="submit" disabled={busy}>Save address</button></form>
    <p>Chat is {enabled?'enabled':'disabled'}.</p><button className="workspace-action" type="button" disabled={busy||!saved||saved!==address.trim()} onClick={toggle}>{enabled?'Disable chat':'Enable chat'}</button>
    {enabled && code && <><p>Add this code before the closing &lt;/body&gt; tag on your website.</p><textarea readOnly aria-label="Website chat installation code" value={code} rows={3}/><p>Messages are sent to the AI provider to create replies. This chat does not save conversations or support team replies yet.</p></>}
    {message && <p role="status">{message}</p>}
  </div>;
}
