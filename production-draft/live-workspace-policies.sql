-- Apply only with the reviewed live membership and role helpers in the same
-- transaction. These policies and grants make the staged tables available.
grant select on public.hotel_agents,public.hotel_daily_figures,public.task_assignments,public.workspace_messages to authenticated;
grant select,insert on public.housekeeping_rooms,public.front_desk_movements,public.hotel_maintenance,public.guest_feedback to authenticated;
grant update(status,updated_at,occupancy_status) on public.housekeeping_rooms to authenticated;
grant update(status) on public.front_desk_movements,public.hotel_maintenance,public.guest_feedback to authenticated;
grant select,insert,delete on public.hotel_review_settings to authenticated;
grant update(review_url,updated_at) on public.hotel_review_settings to authenticated;
grant select on public.task_notifications to authenticated;
grant update(read_at) on public.task_notifications to authenticated;
grant select on public.ai_usage_periods to authenticated;

create policy live_agent_read on public.hotel_agents for select to authenticated using(public.is_workspace_member(workspace_id));
create policy live_figures_read on public.hotel_daily_figures for select to authenticated using(public.is_workspace_member(workspace_id));
create policy live_housekeeping_read on public.housekeeping_rooms for select to authenticated using(public.is_workspace_member(workspace_id));
create policy live_housekeeping_insert on public.housekeeping_rooms for insert to authenticated with check(public.is_workspace_member(workspace_id));
create policy live_housekeeping_update on public.housekeeping_rooms for update to authenticated using(public.is_workspace_member(workspace_id)) with check(public.is_workspace_member(workspace_id));
create policy live_front_desk_read on public.front_desk_movements for select to authenticated using(public.is_workspace_member(workspace_id));
create policy live_front_desk_insert on public.front_desk_movements for insert to authenticated with check(public.is_workspace_member(workspace_id) and created_by=auth.uid());
create policy live_front_desk_update on public.front_desk_movements for update to authenticated using(public.is_workspace_member(workspace_id)) with check(public.is_workspace_member(workspace_id));
create policy live_maintenance_read on public.hotel_maintenance for select to authenticated using(public.is_workspace_member(workspace_id));
create policy live_maintenance_insert on public.hotel_maintenance for insert to authenticated with check(public.is_workspace_member(workspace_id) and created_by=auth.uid());
create policy live_maintenance_update on public.hotel_maintenance for update to authenticated using(public.is_workspace_member(workspace_id)) with check(public.is_workspace_member(workspace_id));
create policy live_feedback_read on public.guest_feedback for select to authenticated using(public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]));
create policy live_feedback_insert on public.guest_feedback for insert to authenticated with check(public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]) and created_by=auth.uid());
create policy live_feedback_update on public.guest_feedback for update to authenticated using(public.has_workspace_role(workspace_id,array['owner','admin','member']::text[])) with check(public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]));
create policy live_reviews_read on public.hotel_review_settings for select to authenticated using(public.has_workspace_role(workspace_id,array['owner','admin','member']::text[]));
create policy live_reviews_insert on public.hotel_review_settings for insert to authenticated with check(public.has_workspace_role(workspace_id,array['owner','admin']::text[]));
create policy live_reviews_update on public.hotel_review_settings for update to authenticated using(public.has_workspace_role(workspace_id,array['owner','admin']::text[])) with check(public.has_workspace_role(workspace_id,array['owner','admin']::text[]));
create policy live_reviews_delete on public.hotel_review_settings for delete to authenticated using(public.has_workspace_role(workspace_id,array['owner','admin']::text[]));
create policy live_message_read on public.workspace_messages for select to authenticated using(public.is_workspace_member(workspace_id) and (sender_id=auth.uid() or recipient_id=auth.uid()));
create policy live_assignment_read on public.task_assignments for select to authenticated using(public.is_workspace_member(workspace_id) and (assigned_to=auth.uid() or public.has_workspace_role(workspace_id,array['owner','admin']::text[])));
create policy live_notification_read on public.task_notifications for select to authenticated using(recipient_id=auth.uid() and public.is_workspace_member(workspace_id));
create policy live_notification_update on public.task_notifications for update to authenticated using(recipient_id=auth.uid() and public.is_workspace_member(workspace_id)) with check(recipient_id=auth.uid() and public.is_workspace_member(workspace_id));
create policy live_usage_read on public.ai_usage_periods for select to authenticated using(owner_id=auth.uid());

-- Maintenance staff can access maintenance, but not other departments.
create policy live_agent_department on public.hotel_agents as restrictive for all to authenticated using(not public.has_workspace_role(workspace_id,array['maintenance']::text[])) with check(not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy live_figures_department on public.hotel_daily_figures as restrictive for all to authenticated using(not public.has_workspace_role(workspace_id,array['maintenance']::text[])) with check(not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy live_housekeeping_department on public.housekeeping_rooms as restrictive for all to authenticated using(not public.has_workspace_role(workspace_id,array['maintenance']::text[])) with check(not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
create policy live_front_desk_department on public.front_desk_movements as restrictive for all to authenticated using(not public.has_workspace_role(workspace_id,array['maintenance']::text[])) with check(not public.has_workspace_role(workspace_id,array['maintenance']::text[]));
