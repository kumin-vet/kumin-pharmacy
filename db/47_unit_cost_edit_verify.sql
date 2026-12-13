-- db/46 시험. 마지막에 일부러 오류를 내어 모두 되돌린다. 'VERIFY_OK'가 보이면 통과.
do $$
declare
  v_admin_id uuid;
  v_staff_id uuid;
  v_pid int;
  v_sale_id bigint;
  v_cost numeric;
  v_avg numeric;
  v_sale_cost numeric;
  v_failed boolean;
begin
  select id into v_admin_id from public.profiles where role = 'admin' and active limit 1;
  select id into v_staff_id from public.profiles where role = 'staff' and active limit 1;
  select id into v_pid from public.products where active order by id limit 1;
  if v_admin_id is null or v_pid is null then raise exception 'FAIL fixture missing'; end if;

  -- 1) 관리자: rpc_update_product_cost로 기준 원가·평균원가 동시 갱신
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id::text, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.rpc_update_product_cost(v_pid, 12300);

  perform set_config('role', 'postgres', true);
  select purchase_price into v_cost from public.product_costs where product_id = v_pid;
  select avg_cost into v_avg from public.product_stock_costs where product_id = v_pid;
  if v_cost <> 12300 or v_avg <> 12300 then raise exception 'FAIL update cost % / %', v_cost, v_avg; end if;

  -- 2) 관리자: rpc_create_sale에 unit_cost 전달 -> 이번 판매 원가 + 기준 원가 + 평균원가 동시 갱신
  perform set_config('role', 'authenticated', true);
  v_sale_id := public.rpc_create_sale(
    gen_random_uuid(),
    'card',
    jsonb_build_array(jsonb_build_object('product_id', v_pid, 'quantity', 2, 'unit_price', 25000, 'unit_cost', 15500))
  );

  perform set_config('role', 'postgres', true);
  select c.unit_cost into v_sale_cost
    from public.sale_items si join public.sale_item_costs c on c.sale_item_id = si.id
   where si.sale_id = v_sale_id limit 1;
  select purchase_price into v_cost from public.product_costs where product_id = v_pid;
  select avg_cost into v_avg from public.product_stock_costs where product_id = v_pid;
  if v_sale_cost <> 15500 or v_cost <> 15500 or v_avg <> 15500 then
    raise exception 'FAIL sale cost override % / % / %', v_sale_cost, v_cost, v_avg;
  end if;

  -- 3) 직원: rpc_update_product_cost 거부, rpc_create_sale의 unit_cost는 무시
  if v_staff_id is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_staff_id::text, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    v_failed := false;
    begin
      perform public.rpc_update_product_cost(v_pid, 999);
    exception when sqlstate '42501' then v_failed := true;
    end;
    if not v_failed then raise exception 'FAIL staff allowed rpc_update_product_cost'; end if;

    v_sale_id := public.rpc_create_sale(
      gen_random_uuid(),
      'cash',
      jsonb_build_array(jsonb_build_object('product_id', v_pid, 'quantity', 1, 'unit_price', 25000, 'unit_cost', 100))
    );
    perform set_config('role', 'postgres', true);
    select purchase_price into v_cost from public.product_costs where product_id = v_pid;
    if v_cost <> 15500 then raise exception 'FAIL staff overwrote cost %', v_cost; end if;
  end if;

  raise exception 'VERIFY_OK';
end $$;
