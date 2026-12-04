"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";

const sections: Array<{ label: string; items: Array<{ name: string; description: string; href?: string }> }> = [
  { label: "YOUR WORKSPACE", items: [
    { name: "Workspaces", description: "Your workspaces and teams", href: "/workspace" },
    { name: "Hotel demo", description: "Explore sample operations", href: "/index.html" },
  ] },
  { label: "BUILD", items: [
    { name: "AI agents", description: "Build and test assistants", href: "/workspace" },
    { name: "Test agents", description: "Try conversations", href: "/workspace" },
    { name: "Deploy", description: "Website chat sandbox", href: "/workspace" },
    { name: "Branding", description: "Your brand and identity" },
  ] },
  { label: "OPERATE", items: [
    { name: "Conversations", description: "Sandbox chat history", href: "/workspace" },
    { name: "Tasks", description: "Choose a hotel to view work", href: "/workspace" },
    { name: "Performance", description: "Reports and insights" },
    { name: "Integrations", description: "Connect your tools" },
  ] },
  { label: "ACCOUNT", items: [
    { name: "Plans & billing", description: "View your test plan", href: "/plans" },
    { name: "Usage", description: "View AI test credits", href: "/plans#ai-credits" },
    { name: "Team", description: "Choose a workspace to manage teammates", href: "/workspace" },
    { name: "Affiliates", description: "Partner referrals" },
    { name: "AI connections", description: "Connect AI providers" },
    { name: "Settings", description: "Account preferences" },
  ] },
  { label: "HELP", items: [
    { name: "Tutorials", description: "Guides and videos" },
    { name: "Feedback", description: "Share your ideas" },
    { name: "Support", description: "Get help" },
  ] },
];

export function WorkspaceNavigation() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const workspaceId = pathname.match(/^\/workspace\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i)?.[1];
  const hotelPath = workspaceId ? `/workspace/${workspaceId}` : null;
  if (hotelPath && pathname === `${hotelPath}/maintenance`) return (<>
    <button className="platform-menu-toggle" type="button" aria-expanded={open} aria-controls="maintenance-sidebar" onClick={() => setOpen(!open)}>{open ? "Close menu" : "☰  Menu"}</button>
    <aside id="maintenance-sidebar" className={`platform-sidebar${open ? " is-open" : ""}`} aria-label="Maintenance navigation">
      <Link href="/workspace" className="platform-sidebar-brand"><span>y</span> YOKUBO</Link>
      <nav className="platform-hotel-menu"><p>YOUR HOTEL</p><Link className="platform-hotel-link" href="/workspace">← All workspaces</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#tasks`}>✓ Tasks</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#task-notifications`}>♢ Notifications</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#team-messages`}>✉ Messages</Link><Link className="platform-hotel-link is-active" href={`${hotelPath}/maintenance#maintenance`}>◇ Maintenance</Link></nav>
    </aside>
  </>);
  return (
    <>
      <button className="platform-menu-toggle" type="button" aria-expanded={open} aria-controls="platform-sidebar" onClick={() => setOpen(!open)}>
        {open ? "Close menu" : "☰  Menu"}
      </button>
      <aside id="platform-sidebar" className={`platform-sidebar${open ? " is-open" : ""}`} aria-label="YOKUBO navigation">
        <Link href="/workspace" className="platform-sidebar-brand" onClick={() => setOpen(false)}><span>y</span> YOKUBO</Link>
        <p className="platform-sidebar-caption">YOUR CREATOR WORKSPACE</p>
        <nav aria-label="Platform menu">
          {hotelPath && !pathname.endsWith("/agents") && !pathname.endsWith("/demos") && !pathname.endsWith("/conversations") && <div className="platform-hotel-menu">
            <p>THIS HOTEL</p>
            <Link href={hotelPath} className={`platform-hotel-link${pathname === hotelPath ? " is-active" : ""}`} onClick={() => setOpen(false)}><span aria-hidden="true">▦</span> Overview</Link>
            <Link href={`${hotelPath}#tasks`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">✓</span> Tasks</Link>
            <Link href={`${hotelPath}#task-notifications`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">♢</span> Notifications</Link>
            <Link href={`${hotelPath}#team-messages`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">✉</span> Messages</Link>
            <Link href={`${hotelPath}#daily-figures`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">◔</span> Daily figures</Link>
            <Link href={`${hotelPath}#hotel-requests`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">≡</span> Requests</Link>
            <Link href={`${hotelPath}#housekeeping`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">◇</span> Housekeeping</Link>
            <Link href={`${hotelPath}#front-desk`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">↗</span> Front desk</Link>
            <Link href={`${hotelPath}#maintenance`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">◇</span> Maintenance</Link>
            <Link href={`${hotelPath}#reports`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">▥</span> Reports</Link>
            <Link href={`${hotelPath}#team`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">♙</span> Team</Link>
            <Link href={`${hotelPath}#guest-experience`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">☆</span> Guest experience</Link>
            <Link href={`${hotelPath}#hotel-details`} className="platform-hotel-link" onClick={() => setOpen(false)}><span aria-hidden="true">⌂</span> Hotel details</Link>
            <Link href={`${hotelPath}/agents`} className={`platform-hotel-link${pathname === `${hotelPath}/agents` ? " is-active" : ""}`} onClick={() => setOpen(false)}><span aria-hidden="true">✦</span> AI agents</Link>
          </div>}
          {sections.map((section) => <div className="platform-nav-section" key={section.label}>
            <h2>{section.label}</h2>
            {section.items.map((item) => item.href ? (
              <Link className={`platform-nav-item${(item.name === "Workspaces" && pathname === "/workspace") || (item.name === "AI agents" && pathname.endsWith("/agents")) || (item.name === "Test agents" && pathname.endsWith("/demos")) || (item.name === "Conversations" && pathname.endsWith("/conversations")) ? " is-active" : ""}`} href={item.name === "AI agents" && hotelPath ? `${hotelPath}/agents` : item.name === "Test agents" && hotelPath ? `${hotelPath}/demos` : item.name === "Deploy" && hotelPath ? `${hotelPath}/agents#your-agents` : item.name === "Conversations" && hotelPath ? `${hotelPath}/conversations` : item.name === "Team" && hotelPath ? `${hotelPath}#team` : item.name === "Tasks" && hotelPath ? `${hotelPath}#tasks` : item.href} key={item.name} onClick={() => setOpen(false)}>
                <span className="platform-nav-symbol" aria-hidden="true">◈</span><span><strong>{item.name}</strong><small>{item.description}</small></span>
              </Link>
            ) : (
              <div className="platform-nav-item platform-nav-upcoming" key={item.name}>
                <span className="platform-nav-symbol" aria-hidden="true">◇</span><span><strong>{item.name}</strong><small>{item.description}</small></span><span className="platform-soon">Soon</span>
              </div>
            ))}
          </div>)}
        </nav>
        <div className="platform-credits"><strong>AI credits</strong><p>See your AI test credit allowance.</p><Link href="/plans#ai-credits">View test credits →</Link></div>
      </aside>
    </>
  );
}

