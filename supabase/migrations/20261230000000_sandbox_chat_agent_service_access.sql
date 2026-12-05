-- Allow the sandbox server to read the agent fields needed to serve website chat.
grant select (id, workspace_id, name, job, instructions, knowledge, website_origin,
              website_business_name, website_greeting, website_color)
  on public.hotel_agents to service_role;
