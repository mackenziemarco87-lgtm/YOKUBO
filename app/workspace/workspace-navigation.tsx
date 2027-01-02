"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";

/* Menu icons from Lucide. License:
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
const iconShapes: Record<string, React.ReactNode> = {
  "Workspaces": <><rect width="7" height="9" x="3" y="3" rx="1" />
  <rect width="7" height="5" x="14" y="3" rx="1" />
  <rect width="7" height="9" x="14" y="12" rx="1" />
  <rect width="7" height="5" x="3" y="16" rx="1" /></>,
  "Hotel demo": <><path d="M10 22v-6.57" />
  <path d="M12 11h.01" />
  <path d="M12 7h.01" />
  <path d="M14 15.43V22" />
  <path d="M15 16a5 5 0 0 0-6 0" />
  <path d="M16 11h.01" />
  <path d="M16 7h.01" />
  <path d="M8 11h.01" />
  <path d="M8 7h.01" />
  <rect x="4" y="2" width="16" height="20" rx="2" /></>,
  "AI agents": <><path d="M2 6h4" />
  <path d="M2 10h4" />
  <path d="M2 14h4" />
  <path d="M2 18h4" />
  <rect width="16" height="20" x="4" y="2" rx="2" />
  <path d="M9.5 8h5" />
  <path d="M9.5 12H16" />
  <path d="M9.5 16H14" /></>,
  "Test agents": <><path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  <path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" /></>,
  "Deploy": <><path d="M12 3v12" />
  <path d="m17 8-5-5-5 5" />
  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /></>,
  "Branding": <><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
  <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
  <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
  <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
  <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /></>,
  "Conversations": <><path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  <path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" /></>,
  "Tasks": <><path d="M13 5h8" />
  <path d="M13 12h8" />
  <path d="M13 19h8" />
  <path d="m3 17 2 2 4-4" />
  <rect x="3" y="4" width="6" height="6" rx="1" /></>,
  "Performance": <><path d="M5 21v-6" />
  <path d="M12 21V3" />
  <path d="M19 21V9" /></>,
  "Integrations": <><path d="M12 22v-5" />
  <path d="M15 8V2" />
  <path d="M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z" />
  <path d="M9 8V2" /></>,
  "Plans & billing": <><rect width="20" height="14" x="2" y="5" rx="2" />
  <line x1="2" x2="22" y1="10" y2="10" />
  <path d="M6 14h2" /></>,
  "Usage": <><path d="M3 3v16a2 2 0 0 0 2 2h16" />
  <path d="M18 17V9" />
  <path d="M13 17V5" />
  <path d="M8 17v-3" /></>,
  "Admin dashboard": <><rect width="18" height="18" x="3" y="3" rx="2" />
  <path d="M3 9h18" /></>,
  "Team": <><path d="M14 22v-1a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v1" />
  <path d="M22 16v-1a3 3 0 0 0-3-3h-4" />
  <circle cx="16" cy="5" r="3" />
  <circle cx="8" cy="11" r="3" /></>,
  "Affiliates": <><path d="m11 17 2 2a1 1 0 1 0 3-3" />
  <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
  <path d="m21 3 1 11h-2" />
  <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
  <path d="M3 4h8" /></>,
  "AI connections": <><path d="M17 19a1 1 0 0 1-1-1v-2a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a1 1 0 0 1-1 1z" />
  <path d="M17 21v-2" />
  <path d="M19 14V6.5a1 1 0 0 0-7 0v11a1 1 0 0 1-7 0V10" />
  <path d="M21 21v-2" />
  <path d="M3 5V3" />
  <path d="M4 10a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2a2 2 0 0 1-2 2z" />
  <path d="M7 5V3" /></>,
  "Settings": <><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
  <circle cx="12" cy="12" r="3" /></>,
  "Tutorials": <><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
  <path d="M22 10v6" />
  <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></>,
  "Feedback": <><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" /></>,
  "Support": <><circle cx="12" cy="12" r="10" />
  <path d="m4.93 4.93 4.24 4.24" />
  <path d="m14.83 9.17 4.24-4.24" />
  <path d="m14.83 14.83 4.24 4.24" />
  <path d="m9.17 14.83-4.24 4.24" />
  <circle cx="12" cy="12" r="4" /></>,
  "Overview": <><rect width="7" height="9" x="3" y="3" rx="1" />
  <rect width="7" height="5" x="14" y="3" rx="1" />
  <rect width="7" height="9" x="14" y="12" rx="1" />
  <rect width="7" height="5" x="3" y="16" rx="1" /></>,
  "Notifications": <><path d="M10.268 21a2 2 0 0 0 3.464 0" />
  <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" /></>,
  "Messages": <><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" /></>,
  "Daily figures": <><path d="M3 3v16a2 2 0 0 0 2 2h16" />
  <path d="M18 17V9" />
  <path d="M13 17V5" />
  <path d="M8 17v-3" /></>,
  "Requests": <><rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
  <path d="M12 11h4" />
  <path d="M12 16h4" />
  <path d="M8 11h.01" />
  <path d="M8 16h.01" /></>,
  "Housekeeping": <><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8" />
  <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
  <path d="M12 4v6" />
  <path d="M2 18h20" /></>,
  "Front desk": <><path d="M10 22v-6.57" />
  <path d="M12 11h.01" />
  <path d="M12 7h.01" />
  <path d="M14 15.43V22" />
  <path d="M15 16a5 5 0 0 0-6 0" />
  <path d="M16 11h.01" />
  <path d="M16 7h.01" />
  <path d="M8 11h.01" />
  <path d="M8 7h.01" />
  <rect x="4" y="2" width="16" height="20" rx="2" /></>,
  "Maintenance": <><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z" /></>,
  "Reports": <><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
  <path d="M14 2v5a1 1 0 0 0 1 1h5" />
  <path d="M8 18v-1" />
  <path d="M12 18v-6" />
  <path d="M16 18v-3" /></>,
  "Guest experience": <><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" /></>,
  "Hotel details": <><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
  <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
};

function MenuToggleIcon({ open }: { open: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><path d={open ? "M5 5l14 14M19 5L5 19" : "M4 6h16M4 12h16M4 18h16"} /></svg>;
}

function MenuIcon({ name }: { name: string }) {
  return <span className="platform-nav-symbol" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">{iconShapes[name] || iconShapes.Workspaces}</svg></span>;
}

const sections: Array<{ label: string; items: Array<{ name: string; description: string; href?: string }> }> = [
  { label: "YOUR WORKSPACE", items: [
    { name: "Workspaces", description: "Your workspaces and teams", href: "/workspace" },
    { name: "Hotel demo", description: "Explore sample operations", href: "/index.html" },
  ] },
  { label: "BUILD", items: [
    { name: "AI agents", description: "Build and test assistants", href: "/workspace" },
    { name: "Test agents", description: "Try conversations", href: "/workspace" },
    { name: "Deploy", description: "Website chat sandbox", href: "/workspace" },
    { name: "Branding", description: "Website chat appearance", href: "/workspace" },
  ] },
  { label: "OPERATE", items: [
    { name: "Conversations", description: "Sandbox chat history", href: "/workspace" },
    { name: "Tasks", description: "Choose a hotel to view work", href: "/workspace" },
    { name: "Performance", description: "Sandbox chat insights", href: "/workspace" },
    { name: "Integrations", description: "Messaging and tools", href: "/workspace" },
  ] },
  { label: "ACCOUNT", items: [
    { name: "Plans & billing", description: "View your test plan", href: "/plans" },
    { name: "Usage", description: "View AI test credits", href: "/plans#ai-credits" },
    { name: "Team", description: "Choose a workspace to manage teammates", href: "/workspace" },
    { name: "Affiliates", description: "Partner referrals", href: "/workspace/affiliates" },
    { name: "AI connections", description: "AI provider status", href: "/workspace/ai-connections" },
    { name: "Settings", description: "Account preferences", href: "/workspace/settings" },
  ] },
  { label: "HELP", items: [
    { name: "Tutorials", description: "Guides and videos", href: "/workspace/tutorials" },
    { name: "Feedback", description: "Share your ideas", href: "/workspace/feedback" },
    { name: "Support", description: "Get help", href: "/workspace/support" },
  ] },
];

export function WorkspaceNavigation({ isPlatformAdmin = false, enforceExperiences = false, productionMode = false, workspaceExperiences = {} }: { isPlatformAdmin?: boolean; enforceExperiences?: boolean; productionMode?: boolean; workspaceExperiences?: Record<string, "hotel" | "business"> }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const workspaceId = pathname.match(/^\/workspace\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i)?.[1];
  const hotelPath = workspaceId ? `/workspace/${workspaceId}` : null;
  const isHotel = !enforceExperiences || Boolean(workspaceId && workspaceExperiences[workspaceId] === "hotel");
  const hasHotel = !enforceExperiences || Object.values(workspaceExperiences).includes("hotel");
  if (hotelPath && isHotel && pathname === `${hotelPath}/maintenance`) return (<>
    <button className="platform-menu-toggle" type="button" aria-expanded={open} aria-controls="maintenance-sidebar" onClick={() => setOpen(!open)}><MenuToggleIcon open={open} />{open ? "Close menu" : "Menu"}</button>
    <aside id="maintenance-sidebar" className={`platform-sidebar${open ? " is-open" : ""}`} aria-label="Maintenance navigation">
      <Link href="/workspace" className="platform-sidebar-brand"><span>y</span> YOKUBO</Link>
      <nav className="platform-hotel-menu"><p>YOUR HOTEL</p><Link className="platform-hotel-link" href="/workspace">← All workspaces</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#tasks`}><MenuIcon name="Tasks" /> Tasks</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#task-notifications`}><MenuIcon name="Notifications" /> Notifications</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#team-messages`}><MenuIcon name="Messages" /> Messages</Link><Link className="platform-hotel-link is-active" href={`${hotelPath}/maintenance#maintenance`}><MenuIcon name="Maintenance" /> Maintenance</Link></nav>
    </aside>
  </>);
  return (
    <>
      <button className="platform-menu-toggle" type="button" aria-expanded={open} aria-controls="platform-sidebar" onClick={() => setOpen(!open)}>
        <MenuToggleIcon open={open} />{open ? "Close menu" : "Menu"}
      </button>
      <aside id="platform-sidebar" className={`platform-sidebar${open ? " is-open" : ""}`} aria-label="YOKUBO navigation">
        <Link href="/workspace" className="platform-sidebar-brand" onClick={() => setOpen(false)}><span>y</span> YOKUBO</Link>
        <p className="platform-sidebar-caption">YOUR CREATOR WORKSPACE</p>
        <nav aria-label="Platform menu">
          {isPlatformAdmin && <div className="platform-nav-section"><h2>ADMIN</h2><Link className="platform-nav-item" href="/admin/subscriptions" onClick={() => setOpen(false)}><MenuIcon name="Admin dashboard" /><span><strong>Admin dashboard</strong><small>{productionMode ? "View subscriptions" : "View test subscriptions"}</small></span></Link></div>}
          {hotelPath && isHotel && !pathname.includes(`${hotelPath}/agents`) && !pathname.endsWith("/deploy") && !pathname.endsWith("/demos") && !pathname.endsWith("/conversations") && !pathname.endsWith("/integrations") && <div className="platform-hotel-menu">
            <p>THIS HOTEL</p>
            <Link href={hotelPath} className={`platform-hotel-link${pathname === hotelPath ? " is-active" : ""}`} onClick={() => setOpen(false)}><MenuIcon name="Overview" /> Overview</Link>
            <Link href={`${hotelPath}#tasks`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Tasks" /> Tasks</Link>
            <Link href={`${hotelPath}#task-notifications`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Notifications" /> Notifications</Link>
            <Link href={`${hotelPath}#team-messages`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Messages" /> Messages</Link>
            <Link href={`${hotelPath}#daily-figures`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Daily figures" /> Daily figures</Link>
            <Link href={`${hotelPath}#hotel-requests`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Requests" /> Requests</Link>
            <Link href={`${hotelPath}#housekeeping`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Housekeeping" /> Housekeeping</Link>
            <Link href={`${hotelPath}#front-desk`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Front desk" /> Front desk</Link>
            <Link href={`${hotelPath}#maintenance`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Maintenance" /> Maintenance</Link>
            <Link href={`${hotelPath}#reports`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Reports" /> Reports</Link>
            <Link href={`${hotelPath}#team`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Team" /> Team</Link>
            <Link href={`${hotelPath}#guest-experience`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Guest experience" /> Guest experience</Link>
            <Link href={`${hotelPath}#hotel-details`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Hotel details" /> Hotel details</Link>
            <Link href={`${hotelPath}/agents`} className={`platform-hotel-link${pathname === `${hotelPath}/agents` ? " is-active" : ""}`} onClick={() => setOpen(false)}><MenuIcon name="AI agents" /> AI agents</Link>
          </div>}
          {sections.map((section) => <div className="platform-nav-section" key={section.label}>
            <h2>{section.label}</h2>
            {section.items.filter((item) => (item.name !== "Hotel demo" || hasHotel) && (item.name !== "Tasks" || (hotelPath ? isHotel : hasHotel))).map((item) => item.href ? (
              <Link className={`platform-nav-item${(item.name === "Workspaces" && pathname === "/workspace") || (item.name === "AI agents" && pathname.endsWith("/agents")) || (item.name === "Test agents" && pathname.endsWith("/demos")) || (item.name === "Conversations" && pathname.endsWith("/conversations")) || (item.name === "Integrations" && pathname.endsWith("/integrations")) || (item.name === "Performance" && pathname.endsWith("/performance")) || (item.name === "Branding" && pathname.endsWith("/branding")) ? " is-active" : ""}`} href={item.name === "AI agents" && hotelPath ? `${hotelPath}/agents` : item.name === "Test agents" && hotelPath ? `${hotelPath}/demos` : item.name === "Deploy" && hotelPath ? `${hotelPath}/deploy` : item.name === "Conversations" && hotelPath ? `${hotelPath}/conversations` : item.name === "Integrations" && hotelPath ? `${hotelPath}/integrations` : item.name === "Performance" && hotelPath ? `${hotelPath}/performance` : item.name === "Branding" && hotelPath ? `${hotelPath}/branding` : item.name === "Team" && hotelPath ? `${hotelPath}#team` : item.name === "Tasks" && hotelPath ? `${hotelPath}#tasks` : item.href} key={item.name} onClick={() => setOpen(false)}>
                <MenuIcon name={item.name} /><span><strong>{item.name}</strong><small>{productionMode && item.name === "Plans & billing" ? "View your subscription" : item.description}</small></span>
              </Link>
            ) : (
              <div className="platform-nav-item platform-nav-upcoming" key={item.name}>
                <MenuIcon name={item.name} /><span><strong>{item.name}</strong><small>{item.description}</small></span><span className="platform-soon">Soon</span>
              </div>
            ))}
          </div>)}
        </nav>
        <div className="platform-credits"><strong>AI credits</strong><p>See your AI test credit allowance.</p><Link href="/plans#ai-credits">View test credits →</Link></div>
      </aside>
    </>
  );
}


