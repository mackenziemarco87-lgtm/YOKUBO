/* Sandbox website chat. The server must explicitly enable the feature. */
(() => {
  const script = document.currentScript;
  if (!script) return;
  const id = script.getAttribute("data-agent");
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
  if (!globalThis.crypto?.randomUUID) return;
  let conversationId = globalThis.crypto.randomUUID();
  const endpoint = new URL("/api/website-chat", script.src);
  endpoint.searchParams.set("id", id);
  const host = document.createElement("div");
  host.style.position = "relative"; host.style.zIndex = "2147483000";
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `:host{all:initial;font-family:system-ui,sans-serif}.launch{position:fixed;right:20px;bottom:20px;border:0;border-radius:26px;padding:14px 18px;background:var(--accent);color:white;cursor:pointer;font:600 14px system-ui}.panel{position:fixed;right:20px;bottom:20px;width:min(340px,calc(100vw - 40px));border-radius:14px;overflow:hidden;background:white;box-shadow:0 12px 40px #0004;color:#163332}.head{display:flex;justify-content:space-between;align-items:center;padding:14px;background:var(--accent);color:white}.head button{border:0;background:transparent;color:white;font-size:22px;cursor:pointer}.notice{margin:0;padding:8px 12px;background:#eef5f3;color:#385751;font:11px system-ui}.messages{height:240px;overflow:auto;padding:12px;background:#f7faf9}.bubble{max-width:85%;padding:10px;border-radius:10px;background:#e4efed;color:#173c36;font-size:13px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}.user{margin-left:auto;background:#d0eeea}.form{display:flex;gap:6px;padding:10px}.form input{min-width:0;flex:1;padding:10px;border:1px solid #bacdcc;border-radius:8px}.form button{border:0;border-radius:8px;padding:10px;background:var(--accent);color:white;cursor:pointer}.error{padding:0 10px;color:#a52c3b;font-size:12px}.label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}[hidden]{display:none!important}`;
  style.textContent += `.reset{display:block;width:100%;padding:0 12px 12px;border:0;background:#fff;color:#245e70;font:12px system-ui;cursor:pointer}.reset:disabled{opacity:.5;cursor:not-allowed}.reset:focus-visible{outline:2px solid #087e83;outline-offset:-3px}.panel{display:flex;flex-direction:column;max-height:calc(100vh - 40px);max-height:calc(100dvh - 40px)}.messages{flex:1 1 240px;min-height:60px}.head,.notice,.form,.reset{flex-shrink:0}@media(max-width:480px){.panel{left:10px;right:10px;bottom:10px;width:auto;max-height:calc(100vh - 20px);max-height:calc(100dvh - 20px)}.launch{right:12px;bottom:12px}}`;
  root.appendChild(style);
  const launch = document.createElement("button"); launch.className = "launch"; launch.type = "button"; launch.textContent = "Chat with us";
  const panel = document.createElement("section"); panel.className = "panel"; panel.hidden = true; panel.setAttribute("aria-label", "Website chat");
  const header = document.createElement("div"); header.className = "head";
  const title = document.createElement("strong");
  const close = document.createElement("button"); close.type = "button"; close.textContent = "×"; close.setAttribute("aria-label", "Close chat");
  header.append(title, close);
  const notice = document.createElement("p"); notice.className = "notice"; notice.textContent = "Sandbox AI chat. Messages may be saved for the workspace team. Please don’t share sensitive information.";
  const messages = document.createElement("div"); messages.className = "messages"; messages.setAttribute("aria-live", "polite");
  const error = document.createElement("p"); error.className = "error"; error.setAttribute("role", "alert");
  const form = document.createElement("form"); form.className = "form";
  const input = document.createElement("input"); input.maxLength = 1000; input.required = true; input.placeholder = "Type a message…"; input.setAttribute("aria-label", "Your message");
  const send = document.createElement("button"); send.type = "submit"; send.textContent = "Send";
  const reset = document.createElement("button"); reset.type = "button"; reset.className = "reset"; reset.textContent = "Start a new test conversation";
  const checkTeam = document.createElement("button"); checkTeam.type = "button"; checkTeam.className = "reset"; checkTeam.textContent = "Check for team replies";
  const teamStatus = document.createElement("p"); teamStatus.className = "notice"; teamStatus.setAttribute("role", "status"); teamStatus.textContent = "Sandbox only: keep this chat open to check for team replies.";
  form.append(input, send); panel.append(header, notice, messages, error, teamStatus, form, checkTeam, reset); root.append(launch, panel);
  const history = [];
  let greeting = "";
  let lastTeamReply = "";
  const addMessage = (content, role) => {
    const p = document.createElement("p"); p.className = `bubble ${role}`;
    // Render simple emphasis with DOM nodes; never interpret assistant text as HTML.
    if (role === "assistant") {
      const parts = content.split(/(\*\*[^*\n]+\*\*)/g);
      for (const part of parts) {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) { const strong = document.createElement("strong"); strong.textContent = part.slice(2, -2); p.appendChild(strong); }
        else p.appendChild(document.createTextNode(part));
      }
    } else p.textContent = content;
    messages.appendChild(p); messages.scrollTop = messages.scrollHeight;
  };
  launch.addEventListener("click", () => { panel.hidden = false; launch.hidden = true; input.focus(); });
  close.addEventListener("click", () => { panel.hidden = true; launch.hidden = false; launch.focus(); });
  reset.addEventListener("click", () => { if (send.disabled) return; conversationId = globalThis.crypto.randomUUID(); lastTeamReply = ""; history.length = 0; messages.replaceChildren(); error.textContent = ""; teamStatus.textContent = "Sandbox only: keep this chat open to check for team replies."; input.value = ""; if (greeting) addMessage(greeting, "assistant"); input.focus(); });
  checkTeam.addEventListener("click", async () => {
    if (checkTeam.disabled || send.disabled) return;
    checkTeam.disabled = true; send.disabled = true; reset.disabled = true; teamStatus.textContent = "Checking for team replies…";
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action: "get_team_replies", conversationId, ...(lastTeamReply ? { after: lastTeamReply } : {}) }) });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.replies)) { teamStatus.textContent = data.error || "Could not check for replies. Try again shortly."; return; }
      for (const reply of data.replies) {
        if (typeof reply.id !== "string" || !/^[1-9]\d{0,17}$/.test(reply.id) || typeof reply.content !== "string") continue;
        const bubble = document.createElement("p"); bubble.className = "bubble assistant"; const label = document.createElement("strong"); label.textContent = "Team"; bubble.append(label, document.createElement("br"), document.createTextNode(reply.content)); messages.appendChild(bubble); lastTeamReply = reply.id;
      }
      messages.scrollTop = messages.scrollHeight; teamStatus.textContent = data.replies.length ? "Team replies shown above. The test AI does not see team replies." : "No new team replies. Keep this test chat open and check again later.";
    } catch { teamStatus.textContent = "Could not check for replies. Try again shortly."; }
    finally { checkTeam.disabled = false; send.disabled = false; reset.disabled = false; }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault(); const question = input.value.trim(); if (!question || send.disabled) return;
    send.disabled = true; input.disabled = true; reset.disabled = true; checkTeam.disabled = true; error.textContent = "";
    try {
      const recent = history.slice(-4).map(item => ({ role: item.role, content: item.content.slice(0, 1200) }));
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ message: question, history: recent, conversationId }) });
      const data = await response.json();
      if (!response.ok || typeof data.reply !== "string") { error.textContent = data.error || "Please try again later."; return; }
      if (data.historySaved === false) error.textContent = "This test conversation could not be saved.";
      addMessage(question, "user"); addMessage(data.reply, "assistant"); history.push({ role: "user", content: question }, { role: "assistant", content: data.reply });
      // The service only accepts the last two exchanges; don't retain older messages in memory.
      if (history.length > 4) history.splice(0, history.length - 4);
      input.value = "";
    } catch { error.textContent = "Please try again later."; }
    finally { send.disabled = false; input.disabled = false; reset.disabled = false; checkTeam.disabled = false; input.focus(); }
  });
  const report = (detail) => document.dispatchEvent(new CustomEvent("yokubo-chat-status", { detail }));
  fetch(endpoint, { credentials: "same-origin" }).then(response => { if (!response.ok) throw new Error(`Chat service returned ${response.status}`); return response.json(); }).then(data => {
    if (typeof data.name !== "string" || typeof data.greeting !== "string" || !["#087e83", "#3158a6", "#7746a1", "#324c42"].includes(data.color)) throw new Error("Chat settings are incomplete");
    host.style.setProperty("--accent", data.color); title.textContent = data.name; greeting = data.greeting; addMessage(greeting, "assistant"); document.body.appendChild(host);
    report({ ready: true });
  }).catch(error => { report({ ready: false, message: error.message }); });
})();

