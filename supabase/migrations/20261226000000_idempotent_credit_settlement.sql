-- Sandbox: retrying a completed settlement cannot charge a second credit.
create or replace function public.finish_ai_answer_credit(request_uuid uuid, answered boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare reservation public.ai_credit_reservations%rowtype; owner_uuid uuid;
begin
  select p.owner_id into owner_uuid from public.ai_credit_reservations r join public.ai_usage_periods p on p.subscription_id=r.subscription_id and p.period_start=r.period_start where r.request_id=request_uuid;
  if not found then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_uuid::text, 773501));
  select * into reservation from public.ai_credit_reservations where request_id=request_uuid for update;
  if not found then return false; end if;
  if reservation.status = 'completed' then return answered is true; end if;
  if answered is true then
    update public.ai_credit_reservations set status='completed' where request_id=request_uuid;
    update public.ai_usage_periods set units_used=units_used+1, updated_at=now() where subscription_id=reservation.subscription_id and period_start=reservation.period_start;
  else
    delete from public.ai_credit_reservations where request_id=request_uuid;
  end if;
  return true;
end;
$$;
revoke all on function public.finish_ai_answer_credit(uuid,boolean) from public, anon, authenticated;
grant execute on function public.finish_ai_answer_credit(uuid,boolean) to service_role;

