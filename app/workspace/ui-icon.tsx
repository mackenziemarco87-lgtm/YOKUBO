type IconName = "chart" | "arrival" | "list" | "star" | "building" | "message" | "agents" | "save" | "arrow" | "check";

export function UiIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    chart: <><path d="M4 20h16M6 17v-5m5 5V7m5 10V4" /></>,
    arrival: <><path d="M13 4h6v16h-6M3 12h12m-4-4 4 4-4 4" /></>,
    list: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6M9 10h6m-6 4h6m-6 4h4" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    building: <><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M8 7h2m4 0h2m-8 4h2m4 0h2m-4 10v-5h3v5" /></>,
    message: <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3V6a2 2 0 0 1 1-2Z" />,
    agents: <><rect x="4" y="7" width="16" height="13" rx="3" /><path d="M12 3v4m-4 5h.01M16 12h.01M9 16h6" /></>,
    save: <><path d="M5 3h12l3 3v15H4V3h1Z" /><path d="M8 3v6h8V3M8 21v-8h8v8" /></>,
    arrow: <path d="M4 12h16m-5-5 5 5-5 5" />,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}
