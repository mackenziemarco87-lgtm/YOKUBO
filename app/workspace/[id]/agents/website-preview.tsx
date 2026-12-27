"use client";
import { useState } from "react";
import Link from "next/link";
import { saveWebsiteSettings, saveWebsiteOrigin, manageWebsiteChat, getWebsiteChatStatus, checkWebsiteChatConnection } from "./actions";

type Message = { role: "user" | "assistant"; content: string };

export function WebsitePreview({ agentId, agentName, workspaceId, editable, settings, defaultOpen = false }: { agentId: string; agentName: string; workspaceId: string; editable: boolean; settings: { businessName: string; greeting: string; color: string; origin: string | null }; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [conversation, setConversation] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [businessName, setBusinessName] = useState(settings.businessName);
  const [greeting, setGreeting] = useState(settings.greeting);
  const [color, setColor] = useState(settings.color);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [origin, setOrigin] = useState(settings.origin || "");
  const [savedOrigin, setSavedOrigin] = useState(settings.origin || "");
  const [originSaving, setOriginSaving] = useState(false);
  const [originMessage, setOriginMessage] = useState("");
  const [installOpen, setInstallOpen] = useState(false);
  const [installBusy, setInstallBusy] = useState(false);
  const [installEnabled, setInstallEnabled] = useState(false);
  const [publicId, setPublicId] = useState("");
  const [installMessage, setInstallMessage] = useState("");
  const [installReady, setInstallReady] = useState(false);
  const [installCode, setInstallCode] = useState("");
  const [installBase, setInstallBase] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [checkMessage, setCheckMessage] = useState("");
  const [checking, setChecking] = useState(false);
  async function checkConnection() {
    setChecking(true); setCheckMessage("");
    try { const result = await checkWebsiteChatConnection(workspaceId, agentId); setCheckMessage(result.error || "The sandbox service recognizes this address. This does not confirm the code is installed; open your test website and send a message to check."); }
    catch { setCheckMessage("Could not check the connection. Please try again."); }
    finally { setChecking(false); }
  }
  async function loadInstall() {
    setInstallOpen(true); setInstallBusy(true); setInstallMessage(""); setInstallReady(false);
    try { const result = await getWebsiteChatStatus(workspaceId, agentId); if (result.error) setInstallMessage(result.error); else { setInstallReady(true); setInstallEnabled(Boolean(result.enabled)); setPublicId(result.publicId || ""); setInstallBase(result.baseUrl || ""); } }
    catch { setInstallMessage("Could not load website chat status."); }
    finally { setInstallBusy(false); }
  }
  async function toggleInstall(enabled: boolean) {
    setInstallBusy(true); setInstallMessage(""); setInstallCode("");
    try { const result = await manageWebsiteChat(workspaceId, agentId, enabled); if (result.error) setInstallMessage(result.error); else { setInstallEnabled(Boolean(result.enabled)); setPublicId(result.publicId || ""); setInstallMessage(enabled ? "Sandbox website chat enabled." : "Sandbox website chat disabled."); } }
    catch { setInstallMessage("Could not update website chat."); }
    finally { setInstallBusy(false); }
  }
  async function prepareTest() {
    if (!installBase || installBusy || (savedOrigin && savedOrigin !== installBase)) return;
    setInstallBusy(true); setInstallMessage("");
    try {
      if (!savedOrigin) {
        const saved = await saveWebsiteOrigin(workspaceId, agentId, installBase);
        if (saved.error) { setInstallMessage(saved.error); return; }
        setOrigin(installBase); setSavedOrigin(installBase);
      }
      const result = await manageWebsiteChat(workspaceId, agentId, true);
      if (result.error) { setInstallMessage(result.error); return; }
      setInstallEnabled(Boolean(result.enabled)); setPublicId(result.publicId || "");
      setInstallMessage("Your YOKUBO sandbox test is ready to open.");
    } catch { setInstallMessage("Could not prepare the test. Please try again."); }
    finally { setInstallBusy(false); }
  }
  function showInstallCode() {
    if (!publicId || !installBase) return;
    const scriptUrl = "https://yokubo-sandbox-chat-gateway.vercel.app/website-chat.js";
    setCopyMessage("");
    setInstallCode(`<script src="${scriptUrl}" data-agent="${publicId}" defer></script>`);
  }
  async function copyInstallCode() {
    try { await navigator.clipboard.writeText(installCode); setCopyMessage("Test code copied."); }
    catch { setCopyMessage("Select the code below and copy it manually."); }
  }
  async function saveOrigin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (originSaving) return;
    setOriginSaving(true); setOriginMessage("");
    try { const result = await saveWebsiteOrigin(workspaceId, agentId, origin); setOriginMessage(result.error || "Website address saved. Public chat is not connected yet."); if (!result.error) setSavedOrigin(origin.trim() ? new URL(origin.trim()).origin : ""); }
    catch { setOriginMessage("Could not save your website address. Please try again."); }
    finally { setOriginSaving(false); }
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setSaveMessage("");
    try { const result = await saveWebsiteSettings(workspaceId, agentId, businessName, greeting, color); setSaveMessage(result.error || "Website chat settings saved."); }
    catch { setSaveMessage("Could not save your settings. Please try again."); }
    finally { setSaving(false); }
  }
  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = message.trim();
    if (!question || loading) return;
    setLoading(true); setError("");
    try {
      const history = conversation.slice(-4).map(item => ({ ...item, content: item.content.slice(0, 1200) }));
      const response = await fetch("/api/agent-test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agentId, message: question, history }) });
      const data = await response.json();
      if (!response.ok || typeof data.reply !== "string") setError(data.error || "Unable to test the agent.");
      else { setConversation(previous => [...previous, { role: "user", content: question }, { role: "assistant", content: data.reply }]); setMessage(""); }
    } catch { setError("Unable to reach the test service. Please try again."); }
    finally { setLoading(false); }
  }
  return <details open={defaultOpen || undefined} className="agent-test website-preview agent-action-website"><summary>Preview website chat</summary>
    <p>This is a private mock website. Each successful AI answer uses one credit and counts toward the daily test limit. It is not published or connected to a website. Messages clear when you refresh and go to the AI provider, so use sample information.</p>
    <div className="website-preview-settings"><div className="creator-settings-heading"><span>↗</span><div><h3>Your website test</h3><p>Review your saved address, check the service and follow your test activity.</p></div></div><p><strong>Saved address:</strong> {savedOrigin || "No address saved yet"}</p><p><strong>Sandbox status:</strong> {installReady ? (installEnabled ? "Enabled" : "Disabled") : "Open Website chat setup to load status"}</p><button className="workspace-action" type="button" disabled={checking} onClick={checkConnection}>{checking ? "Checking…" : "Check sandbox connection"}</button>{checkMessage && <span role="status">{checkMessage}</span>}<p><Link href={`/workspace/${workspaceId}/conversations`}>View test conversations →</Link></p><p><Link href="/plans#ai-credits">View AI credit use →</Link></p><p><Link href={`/workspace/${workspaceId}/privacy`}>How sandbox data is handled →</Link></p><small>If the check fails, save the exact HTTPS address (including www) and enable sandbox chat. If it passes but the chat doesn’t appear, check that the test code is on the site and try a fresh page load.</small></div>
    <form className="website-preview-settings" onSubmit={save}><div className="creator-settings-heading"><span>01</span><div><h3>Make it yours</h3><p>Choose the name, welcome and color visitors will see.</p></div></div><label>Business name<input value={businessName} maxLength={60} required disabled={!editable || saving} onChange={event => setBusinessName(event.target.value)} /></label><label>Welcome message<input value={greeting} maxLength={160} required disabled={!editable || saving} onChange={event => setGreeting(event.target.value)} /></label><label>Chat colour<select value={color} disabled={!editable || saving} onChange={event => setColor(event.target.value)}><option value="#087e83">Teal</option><option value="#3158a6">Blue</option><option value="#7746a1">Purple</option><option value="#324c42">Forest</option></select></label>{editable && <button className="workspace-action" type="submit" disabled={saving}>{saving ? "Saving…" : "Save chat settings"}</button>}{saveMessage && <span role="status">{saveMessage}</span>}</form>
    <form className="website-preview-settings" onSubmit={saveOrigin}><div className="creator-settings-heading"><span>02</span><div><h3>Website address</h3><p>Choose where this sandbox chat can be tested.</p></div></div><label>Website address (optional)<input type="url" value={origin} maxLength={253} placeholder="https://example.com" disabled={!editable || originSaving} onChange={event => setOrigin(event.target.value)} /></label><small>Enter the exact HTTPS website address, including any www. Saving it doesn’t publish the chat.</small>{editable && <button className="workspace-action" type="submit" disabled={originSaving}>{originSaving ? "Saving…" : "Save website address"}</button>}{originMessage && <span role="status">{originMessage}</span>}</form>
    {editable && <div className="website-preview-settings"><div className="creator-settings-heading"><span>03</span><div><h3>Sandbox setup</h3><p>Enable the test and access the installation code.</p></div></div><button type="button" className="workspace-action" disabled={installBusy} onClick={loadInstall}>Website chat setup</button>{installOpen && <><small>This is sandbox testing, not a live installation. Save the exact website address first.</small>{installMessage && <span role="status">{installMessage}</span>}{installReady && <><span>{installEnabled ? "Sandbox chat enabled" : "Sandbox chat disabled"}</span><button type="button" className="workspace-action" disabled={installBusy} onClick={() => toggleInstall(!installEnabled)}>{installEnabled ? "Disable sandbox chat" : "Enable sandbox chat"}</button>{installEnabled && <button type="button" className="workspace-action" onClick={showInstallCode}>Show test installation code</button>}{installCode && <><p><strong>Test installation</strong></p><ol><li>Save the exact address of a test website you control above.</li><li>Copy this code and add it before the closing &lt;/body&gt; tag on that test site.</li><li>Open the test site and send a sample message. Check the conversation in YOKUBO.</li></ol><small>This uses a separate sandbox service. Don’t install it for real visitors yet. Test messages can use credits and may be saved.</small><textarea readOnly aria-label="Test installation code" value={installCode} rows={3} /><button type="button" className="workspace-action" onClick={copyInstallCode}>Copy test code</button>{copyMessage && <span role="status">{copyMessage}</span>}</>}</>}</>}</div>}
    {editable && installOpen && installReady && installBase && (!savedOrigin || savedOrigin === installBase) && <div className="website-preview-settings"><button type="button" className="workspace-action" disabled={installBusy} onClick={prepareTest}>{installBusy ? "Preparing…" : "Set up YOKUBO test"}</button><small>This uses the YOKUBO preview address for a sandbox test.</small></div>}
    {editable && installOpen && installBase && savedOrigin && savedOrigin !== installBase && <div className="website-preview-settings"><small>A different website address is already saved. Use a separate test agent to keep it, or change the address above yourself.</small></div>}
    {editable && installEnabled && publicId && installBase && <p className="website-preview-settings">{savedOrigin === installBase ? <a href={`/website-chat-gateway-test.html?agent=${encodeURIComponent(publicId)}`} target="_blank" rel="noreferrer">Open sandbox installation test ↗</a> : <small>To test on the YOKUBO preview, its exact address must be saved above. To test on another website, save that website’s exact address and use the test code there.</small>} <small>Sandbox website chat allows up to 10 attempts per workspace per day.</small></p>}
    <div className="creator-preview-heading"><span>LIVE PREVIEW</span><strong>See the experience</strong><small>Try the chat with sample information.</small></div>
    <div className="website-preview-canvas" style={{ "--preview-accent": color } as React.CSSProperties}>
      <div className="website-preview-site" aria-hidden="true"><span>{businessName || "Your business"}</span><strong>Welcome to your website</strong><small>See how your assistant could help visitors.</small><i>Explore</i></div>
      {open ? <section className="website-preview-chat" aria-label={`${agentName} website chat preview`}>
        <header><span><strong>{agentName}</strong><small>Website chat · preview</small></span><button type="button" aria-label="Close chat preview" onClick={() => setOpen(false)}>×</button></header>
        <div className="website-preview-messages" aria-live="polite"><p className="website-preview-bubble assistant">{greeting || "Hello! How can I help you today?"}</p>{conversation.map((entry, index) => <p key={index} className={`website-preview-bubble ${entry.role}`}>{entry.content}</p>)}{loading && <p className="website-preview-bubble assistant">Thinking…</p>}</div>
        {error && <p className="website-preview-error" role="alert">{error}</p>}
        <form onSubmit={send}><label className="website-preview-label" htmlFor={`site-message-${agentId}`}>Your message</label><input id={`site-message-${agentId}`} value={message} onChange={event => setMessage(event.target.value)} maxLength={1000} placeholder="Type a message…" disabled={loading} required /><button type="submit" disabled={loading}>Send</button></form>
        {conversation.length > 0 && <button className="website-preview-reset" type="button" disabled={loading} onClick={() => { setConversation([]); setError(""); }}>Start new conversation</button>}
      </section> : <button className="website-preview-launch" type="button" onClick={() => setOpen(true)} aria-label={`Open ${agentName} chat preview`}>✦ Chat with us</button>}
    </div>
  </details>;
}

