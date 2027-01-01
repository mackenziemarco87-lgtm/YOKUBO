import Link from "next/link";
import "../platform-tools.css";
const guides = [
  { title: "Create your first AI agent", body: "Open a workspace, choose AI agents, and give your assistant a name, role and instructions.", link: "/workspace", action: "Choose a workspace" },
  { title: "Teach your agent", body: "Add accurate business information and policies, then test questions to check the answers.", link: "/workspace", action: "Open your workspace" },
  { title: "Understand AI credits", body: "Each successful test answer uses one credit. See your allowance and usage on Plans.", link: "/plans#ai-credits", action: "See credit usage" },
  { title: "Review conversations", body: "In a workspace, open Conversations to review saved sandbox website chats and follow up with your team.", link: "/workspace", action: "Choose a workspace" },
];
export default function Tutorials() { return <main className="platform-tool"><p className="tool-eyebrow">LEARN AT YOUR PACE</p><h1>Learn YOKUBO.</h1><p>Short guides to help you get started in the test workspace.</p><div className="tool-grid">{guides.map((guide,i)=><article className="tool-card" key={guide.title}><p className="tool-eyebrow">0{i+1} · GUIDE</p><h2>{guide.title}</h2><p>{guide.body}</p><Link href={guide.link}>{guide.action} →</Link></article>)}</div></main>; }
