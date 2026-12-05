const paths: Record<string, string> = {
  edit: "M4 20h4L19 9l-4-4L4 16z M13 7l4 4 M4 20l4-1",
  knowledge: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 0z M5 4v16 M9 8h7 M9 12h7 M9 16h5",
  ai: "M12 3v3 M9 3h6 M5 9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z M9 12h.01 M15 12h.01 M9 16h6 M3 11v4 M21 11v4",
  website: "M3 5h18v13H3z M3 9h18 M7 7h.01 M10 7h.01 M8 21h8 M12 18v3 M9 13l-2 2 2 2 M15 13l2 2-2 2",
  demo: "M4 4h16v13H9l-5 4z M9 8l6 3-6 3z",
  deploy: "M5 19l3-7 8-8 4 4-8 8z M8 12l4 4 M15 5l4 4 M5 19l-2 2",
  guide: "M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z M19 15l1 2 2 1-2 1-1 2-1-2-2-1 2-1z",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M5 21v-1a7 7 0 0 1 14 0v1",
};
export function CreatorIcon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name] || paths.guide} /></svg>;
}
export function CreatorTopbar({ email }: { email?: string }) {
  return <header className="creator-topbar"><div className="creator-topbar-title"><span><CreatorIcon name="ai" /></span><strong>Agent Studio</strong></div><div className="creator-topbar-account"><span><CreatorIcon name="account" /></span><span>{email}</span></div></header>;
}

