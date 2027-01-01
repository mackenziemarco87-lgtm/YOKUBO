"use client";
import { useState } from "react";
import Link from "next/link";
import { UiIcon } from "../ui-icon";

type ChatMessage = { role: "assistant" | "user"; text: string };
type ManualFigures = { figure_date: string; occupied_rooms: number; total_rooms: number; arrivals: number; departures: number | null };
export function HotelAssistant({ workspaceId, roomCount, roomsAvailable, requestTitles, requestsAvailable, figures, figuresAvailable }: {
  workspaceId: string; roomCount: number | null; roomsAvailable: boolean; requestTitles: string[]; requestsAvailable: boolean; figures: ManualFigures | null; figuresAvailable: boolean;
}) {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", text: "Hello! I can show your saved room count and open requests. This is a free demo, not live AI." }]);

  function respond(question: string) {
    const text = question.toLowerCase();
    let reply: string;
    if (/request|attention|issue|problem/.test(text)) {
      reply = !requestsAvailable ? "Your requests could not be loaded right now." : requestTitles.length ? `You have ${requestTitles.length} open ${requestTitles.length === 1 ? "request" : "requests"}: ${requestTitles.slice(0, 3).join("; ")}${requestTitles.length > 3 ? "; and more" : ""}. You can manage them in Hotel requests.` : "There are no open requests in this workspace.";
    } else if (/room count|number of rooms|how many rooms|total rooms/.test(text)) {
      reply = !roomsAvailable ? "Your hotel details could not be loaded right now." : roomCount == null ? "A room count hasn't been added yet. You can add it under Hotel details." : `Your hotel has ${roomCount} rooms saved in this workspace.`;
    } else if (/occupancy/.test(text)) {
      reply = !figuresAvailable ? "Daily figures could not be loaded right now." : figures ? `For ${figures.figure_date}, manually entered occupancy is ${Math.round(figures.occupied_rooms / figures.total_rooms * 100)}% (${figures.occupied_rooms} of ${figures.total_rooms} rooms). This is not live data.` : "No occupancy has been entered yet. An owner or admin can add daily figures.";
    } else if (/arrival/.test(text)) {
      reply = !figuresAvailable ? "Daily figures could not be loaded right now." : figures ? `For ${figures.figure_date}, ${figures.arrivals} arrivals were entered manually. A booking system is not connected.` : "No arrivals have been entered yet. A booking system is not connected.";
    } else if (/booking|reservation|guest satisfaction/.test(text)) {
      reply = "That information isn't connected yet. The dashboard will show it when a hotel data source is connected.";
    } else {
      reply = "This free demo can only answer about your saved room count, open requests, and manually entered occupancy or arrivals. It isn't live AI and can't take actions.";
    }
    const additions: ChatMessage[] = [{ role: "user", text: question }, { role: "assistant", text: reply }];
    setMessages(previous => [...previous, ...additions].slice(-11));
    setMessage("");
  }
  return <section className="hotel-assistant" aria-labelledby="hotel-assistant-title">
    <div className="hotel-assistant-heading"><span className="hotel-panel-icon" aria-hidden="true"><UiIcon name="message" /></span><div><h2 id="hotel-assistant-title">Your AI Assistant</h2><p>Here to help your hotel team</p></div><span className="hotel-panel-tag">FREE DEMO</span></div>
    <div className="hotel-assistant-conversation" aria-live="polite">
      {messages.map((item, index) => <div className={`hotel-chat-message ${item.role}`} key={index}><span className="hotel-chat-avatar" aria-hidden="true">{item.role === "assistant" ? "✦" : "Y"}</span><div><div className="hotel-chat-meta">{item.role === "assistant" ? "YOKUBO Assistant" : "You"}</div><p>{item.text}</p></div></div>)}
      {messages.length === 1 && <div className="hotel-chat-prompts"><button type="button" onClick={() => respond("How many rooms?")}>How many rooms? ↗</button><button type="button" onClick={() => respond("Which requests need attention?")}>Requests needing attention ↗</button><button type="button" onClick={() => respond("Are arrivals connected?")}>Are arrivals connected? ↗</button></div>}
    </div>
    <form className="hotel-chat-form" onSubmit={event => { event.preventDefault(); if (message.trim()) respond(message.trim()); }}><label className="hotel-chat-label" htmlFor="hotel-chat-input">Ask your demo assistant</label><div><input id="hotel-chat-input" value={message} onChange={event => setMessage(event.target.value)} placeholder="Ask about your hotel…" maxLength={1000} required /><button type="submit" aria-label="Send question">↑</button></div></form>
    <div className="hotel-chat-footnote"><span>Free demo · limited prepared replies · no AI service called</span><Link href={`/workspace/${workspaceId}/agents`}>Agent Studio →</Link></div>
  </section>;
}

