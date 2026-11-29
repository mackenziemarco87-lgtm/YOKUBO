-- Add room references and an in-progress state to hotel requests.
alter table public.hotel_requests add column room text;
alter table public.hotel_requests add constraint hotel_requests_room_length check (room is null or char_length(btrim(room)) between 1 and 40);
alter table public.hotel_requests drop constraint hotel_requests_status_check;
alter table public.hotel_requests add constraint hotel_requests_status_check check (status in ('open', 'in_progress', 'completed'));
