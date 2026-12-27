-- YOKUBO TEST DATABASE ONLY; abort if inspected rules changed.
begin;
do $migration$
declare row record; definition text; matches integer;
begin
  for row in select * from (values
('accept_workspace_invitation','7159534f197f21f6ab7a9ef7f27f2707','fbd758a5d74db9b7a2b1a44336dc8da5'),
('create_hotel_agent','41ceab04cd70868523451793bd883ab1','b67ca2116c9bbb70eeb694560c876074'),
('create_workspace','0d20ab347e7625d5f051117234623dae','33326f3796fa48b51e2863ac3645d528'),
('finish_sandbox_stripe_reconciliation','63d49f7f65c12f23f0a0c114ddadb2ed','85315977cc97ae81b933d2f7207ef68a'),
('invite_workspace_member','16156d7876d021a493b81046f8de631d','9bba84fddc99947f4bb4eddb66e80c95'),
('reserve_agent_test','6cf3c38b98b48c5d546d5b0c2ee7a9cb','98daacc08db2b3de2fe3a42077603ee4'),
('reserve_ai_answer_credit','ecb0daa42cb61de215d33015a2dfed05','20e69da8fc0f2c3bb919e40acf7f8bee'),
('reserve_website_chat_sandbox','405fc06bd5de085ea18dc6f30010b58c','99427341493439e7dfd69d594b890852'),
('sandbox_workspace_access','5730fe5a56d1f073366ae8df83b06a88','7fdfddec10f9421e8d2a4dd21ff76771'),
('start_sandbox_free_trial','835d3b05beaf384a88dfbeaf23b04f02','16e3428971d976469e8c6c2f380e12e3')
) as expected(name,source_hash,target_hash) loop
    select count(*), min(pg_get_functiondef(p.oid)) into matches, definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=row.name and p.prokind='f';
    if matches<>1 or md5(definition)<>row.source_hash then raise exception 'Function % changed; abort migration', row.name; end if;
    definition := regexp_replace(definition, $pattern$(stripe_price_id|current_price)([[:space:]]*)=[[:space:]]*'price_1UgAJMBuFp984TxnNQJI9Jn7'$pattern$, $replace$\1\2 in ('__OLD_PRO__','__NEW_PRO__')$replace$, 'g');
    definition := regexp_replace(definition, $pattern$(stripe_price_id|current_price)([[:space:]]*)=[[:space:]]*'price_1UjOQXBuFp984Txnyd7RKGKZ'$pattern$, $replace$\1\2 in ('__OLD_HOTEL__','__NEW_HOTEL__')$replace$, 'g');
    definition := replace(definition, $old$'price_1UgAJMBuFp984TxnNQJI9Jn7'$old$, $new$'price_1UgAJMBuFp984TxnNQJI9Jn7','price_1UqARdBuFp984Txnise3AvdP'$new$);
    definition := replace(definition, $old$'price_1UjOQXBuFp984Txnyd7RKGKZ'$old$, $new$'price_1UjOQXBuFp984Txnyd7RKGKZ','price_1UqARrBuFp984TxngLWVBMMl'$new$);
    definition := replace(replace(definition, '__OLD_PRO__', 'price_1UgAJMBuFp984TxnNQJI9Jn7'), '__NEW_PRO__', 'price_1UqARdBuFp984Txnise3AvdP');
    definition := replace(replace(definition, '__OLD_HOTEL__', 'price_1UjOQXBuFp984Txnyd7RKGKZ'), '__NEW_HOTEL__', 'price_1UqARrBuFp984TxngLWVBMMl');
    if md5(definition)<>row.target_hash then raise exception 'Unexpected rewrite for %; abort migration', row.name; end if;
    execute definition;
  end loop;
end $migration$;
commit;

