import { createClient } from "@/lib/supabase/server";
import { sendTeamMessage } from "./message-actions";

type Contact={user_id:string;display_name:string;role:string};
type Message={id:string;sender_id:string;recipient_id:string;sender_name:string;recipient_name:string;body:string;created_at:string};

export async function TeamMessages({id,userId,manager,status}:{id:string;userId:string;manager:boolean;status?:string}) {
  const supabase=await createClient();
  const [contactsResult,messagesResult]=await Promise.all([
    supabase.rpc("list_message_contacts",{target_workspace:id}),
    supabase.rpc("list_my_workspace_messages",{target_workspace:id}),
  ]);
  const contacts:Contact[]=contactsResult.data ?? [];
  const messages:Message[]=messagesResult.data ?? [];
  return <section id="team-messages" className="hotel-detail-section team-messages" aria-labelledby="team-messages-title">
    <div className="hotel-section-title"><span className="hotel-section-emblem" aria-hidden="true">✉</span><div><p className="hotel-section-overline">YOUR HOTEL TEAM</p><h2 id="team-messages-title">Team messages</h2><p>Private in-app messages between you and a teammate.</p></div></div>
    {contactsResult.error || messagesResult.error ? <p className="hotel-section-message">Team messages could not be loaded.</p> : <>
      {status==="sent" && <p className="workspace-notice" role="status">Message sent in YOKUBO.</p>}
      {(status==="invalid" || status==="error") && <p className="workspace-error" role="alert">Couldn’t send the message. Check the recipient and try again.</p>}
      {contacts.length ? <form action={sendTeamMessage} className="message-form"><input type="hidden" name="workspace_id" value={id} /><label htmlFor="message-recipient">Send to</label><select id="message-recipient" name="recipient" required defaultValue=""><option value="" disabled>Choose a teammate</option>{contacts.map(contact=><option key={contact.user_id} value={contact.user_id}>{contact.display_name}</option>)}</select><label htmlFor="message-body">Message</label><textarea id="message-body" name="body" maxLength={1000} required placeholder="Write your message..." rows={3} /><button className="hotel-form-save" type="submit">Send message</button></form>
        : <p className="housekeeping-hint">{manager ? "No teammates have joined yet. Invite a teammate in Team access first." : "When a manager messages you, you can reply here."}</p>}
      <p className="housekeeping-hint">Messages are private to the sender and recipient. Refresh this page to see new messages; email and push notifications are not connected.</p>
      <div className="hotel-request-list-heading"><h3>Your messages</h3><span>Latest {messages.length}</span></div>
      {messages.length ? <ul className="message-list">{messages.map(msg=><li key={msg.id}><div><strong>{msg.sender_id===userId ? `To ${msg.recipient_name}` : `From ${msg.sender_name}`}</strong><time dateTime={msg.created_at}>{new Date(msg.created_at).toLocaleString("en-GB",{timeZone:"UTC",year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})} UTC</time></div><p>{msg.body}</p></li>)}</ul> : <p className="housekeeping-hint">No messages yet.</p>}
    </>}
  </section>;
}
