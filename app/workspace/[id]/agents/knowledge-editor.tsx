"use client";

import { useState } from "react";
import { updateAgentKnowledge } from "./actions";

const marker = "YOKUBO_KNOWLEDGE_V1\n";
const fields = [
  { key: "existing", label: "Existing information", hint: "Your previously saved information stays here.", placeholder: "Any other business details" },
  { key: "services", label: "Services and products", hint: "Describe what the business offers.", placeholder: "Example: guided day trips and private tours" },
  { key: "prices", label: "Prices", hint: "Only include confirmed prices and any conditions.", placeholder: "Example: prices are confirmed by the team before booking" },
  { key: "hours", label: "Opening hours", hint: "Include the time zone if customers might be elsewhere.", placeholder: "Example: Monday–Friday, 9am–5pm East Africa Time" },
  { key: "policies", label: "Policies and common questions", hint: "Add confirmed policies, answers and contact information.", placeholder: "Example: explain the cancellation policy and how to contact the team" },
] as const;
type FieldKey = (typeof fields)[number]["key"];
type Sections = Record<FieldKey, string>;
const blank = (): Sections => ({ existing: "", services: "", prices: "", hours: "", policies: "" });

function readKnowledge(value: string | null): Sections {
  if (!value) return blank();
  if (value.startsWith(marker)) {
    try {
      const parsed: unknown = JSON.parse(value.slice(marker.length));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        if (fields.every(field => typeof record[field.key] === "string") && Object.keys(record).every(key => fields.some(field => field.key === key))) {
          return Object.fromEntries(fields.map(field => [field.key, record[field.key]])) as Sections;
        }
      }
    } catch { /* Preserve unrecognized data below. */ }
  }
  return { ...blank(), existing: value };
}

export function KnowledgeEditor({ workspaceId, agentId, initialKnowledge }: { workspaceId: string; agentId: string; initialKnowledge: string | null }) {
  const [sections, setSections] = useState<Sections>(() => readKnowledge(initialKnowledge));
  const [notice, setNotice] = useState("");
  const hasInformation = fields.some(field => sections[field.key].trim());
  const serialized = hasInformation ? marker + JSON.stringify(sections) : "";
  const tooLong = serialized.length > 12000;
  function update(key: FieldKey, value: string) { setSections(previous => ({ ...previous, [key]: value })); setNotice(""); }
  return <div className="knowledge-editor"><p>Organize the facts your agent can share with customers. Changes are saved together when you select <strong>Save information</strong>.</p>
    <div className="knowledge-templates"><strong>Help your agent answer honestly</strong><p>Use verified information and keep it current. If a detail is missing, the test assistant is instructed to say it doesn’t know and suggest contacting the business directly.</p></div>
    <form action={updateAgentKnowledge} className="workspace-create-form"><input type="hidden" name="workspace_id" value={workspaceId} /><input type="hidden" name="agent_id" value={agentId} /><input type="hidden" name="knowledge" value={serialized} />
      {fields.map(field => <section className="knowledge-section" key={field.key}><div className="knowledge-section-heading"><div><label htmlFor={`knowledge-${field.key}`}>{field.label}</label><p>{field.hint}</p></div><button type="button" disabled={!sections[field.key]} onClick={() => { update(field.key, ""); setNotice(`${field.label} cleared. Save to apply the change.`); }}>Clear</button></div><textarea id={`knowledge-${field.key}`} value={sections[field.key]} onChange={event => update(field.key, event.target.value)} placeholder={field.placeholder} rows={field.key === "existing" && sections.existing ? 9 : 4} /></section>)}
      {notice && <p role="status">{notice}</p>}<small id="knowledge-help">{serialized.length.toLocaleString()} / 12,000 characters, including section labels and formatting.</small>{tooLong && <p className="workspace-error" role="alert">Your information is too long to save. Shorten it to 12,000 characters or fewer.</p>}<button className="workspace-action" type="submit" disabled={tooLong}>Save information</button></form>
  </div>;
}

