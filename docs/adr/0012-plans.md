# ADR 0012: recorded plans

`EXPLAIN (ANALYZE, BUFFERS)` for every v1 query, from `uv run pytest -m index_plans` with `INDEX_PLANS_REPORT` set, on Postgres 18.6 with the full seed, measured on 2026-12-21 on the dev VM (4 cores, 3 GB). Each plan is a second run, so it reads a warm cache. The summary and what it means are in [ADR 0012](0012-indexes-for-v1-queries.md#verification). That summary table keeps its original timings, including the Exercise queries removed by ADR 0047.

## Meals on a Day

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.009..0.009 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.025 ms
Execution Time: 0.014 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND true AND m.day >= %(from_day)s AND m.day <= %(to_day)s
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Nested Loop Left Join  (cost=16.60..54.63 rows=3 width=125) (actual time=0.023..0.030 rows=3.00 loops=1)
  Buffers: shared hit=14
  ->  Limit  (cost=16.32..16.33 rows=3 width=129) (actual time=0.014..0.014 rows=3.00 loops=1)
        Buffers: shared hit=4
        ->  Sort  (cost=16.32..16.33 rows=3 width=129) (actual time=0.013..0.014 rows=3.00 loops=1)
              Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
              Sort Method: quicksort  Memory: 25kB
              Buffers: shared hit=4
              ->  Bitmap Heap Scan on meals m  (cost=4.46..16.29 rows=3 width=129) (actual time=0.009..0.009 rows=3.00 loops=1)
                    Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day >= '2025-12-30'::date) AND (day <= '2025-12-30'::date))
                    Heap Blocks: exact=1
                    Buffers: shared hit=4
                    ->  Bitmap Index Scan on meals_user_day  (cost=0.00..4.46 rows=3 width=0) (actual time=0.004..0.004 rows=3.00 loops=1)
                          Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day >= '2025-12-30'::date) AND (day <= '2025-12-30'::date))
                          Index Searches: 1
                          Buffers: shared hit=3
  ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.000..0.000 rows=0.00 loops=3)
        Index Cond: (id = m.restaurant_id)
        Index Searches: 0
  SubPlan 1
    ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.003..0.003 rows=1.00 loops=3)
          Buffers: shared hit=10
          ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.002..0.002 rows=2.00 loops=3)
                Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                Heap Fetches: 0
                Index Searches: 3
                Buffers: shared hit=10
Planning:
  Buffers: shared hit=6
Planning Time: 0.444 ms
Execution Time: 0.055 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=25.87..25.88 rows=1 width=199) (actual time=0.044..0.045 rows=14.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 26kB
  Buffers: shared hit=47
  ->  Nested Loop  (cost=0.71..25.86 rows=1 width=199) (actual time=0.013..0.038 rows=14.00 loops=1)
        Buffers: shared hit=47
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..17.52 rows=1 width=56) (actual time=0.007..0.010 rows=14.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b7199-bf20-78a0-96d4-3ce7dcd56963,019b705a-3a40-77ab-bd3b-21cef85451fe,019b6f63-0900-7b03-b207-9d37bc2b2139}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 1
              Buffers: shared hit=5
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=14)
              Index Cond: (id = e.food_id)
              Index Searches: 14
              Buffers: shared hit=42
Planning:
  Buffers: shared hit=6
Planning Time: 0.168 ms
Execution Time: 0.064 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=14.37..14.38 rows=1 width=68) (actual time=0.019..0.019 rows=0.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  ->  Nested Loop  (cost=0.57..14.36 rows=1 width=68) (actual time=0.002..0.002 rows=0.00 loops=1)
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..6.06 rows=1 width=48) (actual time=0.001..0.001 rows=0.00 loops=1)
              Index Cond: (meal_id = ANY ('{}'::uuid[]))
              Index Searches: 0
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (never executed)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 0
Planning:
  Buffers: shared hit=6
Planning Time: 0.100 ms
Execution Time: 0.030 ms
```

## Meals newest first

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.004..0.005 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.011 ms
Execution Time: 0.007 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND true
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=468.36..468.48 rows=51 width=125) (actual time=0.359..0.361 rows=51.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 29kB
  Buffers: shared hit=214
  ->  Hash Right Join  (cost=160.28..466.91 rows=51 width=125) (actual time=0.041..0.346 rows=51.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=214
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.002..0.137 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=159.64..159.64 rows=51 width=113) (actual time=0.028..0.029 rows=51.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 14kB
              Buffers: shared hit=22
              ->  Subquery Scan on m  (cost=0.42..159.64 rows=51 width=113) (actual time=0.005..0.023 rows=51.00 loops=1)
                    Buffers: shared hit=22
                    ->  Limit  (cost=0.42..159.13 rows=51 width=129) (actual time=0.005..0.020 rows=51.00 loops=1)
                          Buffers: shared hit=22
                          ->  Index Scan Backward using meals_user_day on meals m_1  (cost=0.42..9983.41 rows=3208 width=129) (actual time=0.005..0.017 rows=51.00 loops=1)
                                Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                Index Searches: 1
                                Buffers: shared hit=22
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.001..0.001 rows=1.00 loops=51)
                Buffers: shared hit=154
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.001 rows=2.00 loops=51)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 51
                      Buffers: shared hit=154
Planning:
  Buffers: shared hit=6
Planning Time: 0.123 ms
Execution Time: 0.398 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=234.38..234.38 rows=2 width=199) (actual time=0.426..0.433 rows=170.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 41kB
  Buffers: shared hit=601
  ->  Nested Loop  (cost=0.71..234.37 rows=2 width=199) (actual time=0.014..0.379 rows=170.00 loops=1)
        Buffers: shared hit=601
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..217.67 rows=2 width=56) (actual time=0.009..0.092 rows=170.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b7199-bf20-78a0-96d4-3ce7dcd56963,019b705a-3a40-77ab-bd3b-21cef85451fe,019b6f63-0900-7b03-b207-9d37bc2b2139,019b6b0b-95c0-784c-9522-071cddba5f3a,019b6a57-39e0-7eea-8a11-6dc46e951e36,019b6753-6fc0-7218-916f-203226b3d9a4,019b65e7-f8e0-75e2-b8e5-0da35867319b,019b6526-cbc0-72c2-b7e7-1d91a4cd3ed4,019b6243-f720-7a78-839e-ae34b4a2806d,019b60f3-f780-7fcd-a796-a61c4966ca42,019b5fc8-96e0-7cb2-9310-1e0563973882,019b5d22-2f00-7cc6-aa75-e405a32387cf,019b5bdc-4180-761e-affc-3dc87ab7517a,019b5ad0-01a0-7a05-8e72-f9ac75edef88,019b57d5-5f40-76ea-98b6-c6d07e844047,019b56b4-10c0-71a3-b402-4f58b4fa6520,019b558d-4400-70de-8614-7e0100b971da,019b52d1-cd80-7b99-8f3a-9e27fc9b3cea,019b518b-e000-75c6-a856-416e50f2526a,019b5074-a3a0-74bc-a008-d69d8a159c33,019b4db8-42c0-736f-8cf1-0227ed022e4f,019b4c34-13c0-73f2-9780-db7b9aded38f,019b4b36-79e0-7c2b-9c9f-c610dce2a6f2,019b4885-1580-7fd7-8ad7-a593c4ed39e8,019b4730-8200-7756-a1f3-467ff2ae14fb,019b4607-e080-7a09-97bf-ca225aa227b3,019b433b-ef40-788d-9788-09c5d4931827,019b4219-b660-7a99-b3fb-1c114513aaeb,019b4124-59e0-70a1-b3b9-660110c0e6e6,019b3e45-2ec0-7518-b30a-81f6331cc1da,019b3cf6-1980-724c-859f-98e8147a7f73,019b3bb9-53c0-7d3d-b209-685ce0611ab9,019b391f-bd20-7586-9334-a9a68afe5f38,019b36b0-43c0-709f-bffe-d95f5b3c2214,019b33d8-6ba0-7d5d-a15f-366011d7e742,019b32a5-b800-75e9-9156-d1b483f6f7b3,019b3189-e7c0-7f73-b9a9-e7d14881a4f0,019b2eab-a700-7239-9180-27b68f93b659,019b2d5a-bd00-73f4-bc29-33d7bf53897f,019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019b2462-9880-7436-9884-781896842a6f,019b22ec-2520-7624-ad7a-10466fa5dc70,019b21fb-5c80-7575-916e-bfa8218e622f,019b1f4f-7660-759b-a762-9c02f93fa77d,019b1dda-d7c0-77d0-9ac4-e3bc25c08466,019b1ce9-24c0-7b7f-a3c9-6a15288acffd}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 20
              Buffers: shared hit=91
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=170)
              Index Cond: (id = e.food_id)
              Index Searches: 170
              Buffers: shared hit=510
Planning:
  Buffers: shared hit=6
Planning Time: 0.183 ms
Execution Time: 0.463 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=36.57..36.57 rows=1 width=68) (actual time=0.026..0.027 rows=5.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=25
  ->  Nested Loop  (cost=0.57..36.56 rows=1 width=68) (actual time=0.010..0.023 rows=5.00 loops=1)
        Buffers: shared hit=25
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..28.25 rows=1 width=48) (actual time=0.006..0.012 rows=5.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b6c7d-7540-7151-96af-82218b27394d,019b3796-0fe0-7c59-b819-a05bb0ec588f,019b2c44-6b00-71cb-8d7a-e4d2d4655c04,019b280e-d7a0-7748-b93e-8e26fe0381f5}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 3
              Buffers: shared hit=10
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.002..0.002 rows=1.00 loops=5)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 5
              Buffers: shared hit=15
Planning:
  Buffers: shared hit=6
Planning Time: 0.120 ms
Execution Time: 0.040 ms
```

## Meals next page

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.004..0.004 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.010 ms
Execution Time: 0.007 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND true AND (m.day, m.occurred_at, m.id) < (%(cursor_day)s, %(cursor_at)s, %(cursor_id)s)
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=468.50..468.63 rows=51 width=125) (actual time=0.370..0.372 rows=51.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 29kB
  Buffers: shared hit=215
  ->  Hash Right Join  (cost=160.43..467.06 rows=51 width=125) (actual time=0.034..0.360 rows=51.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=215
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.002..0.157 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=159.79..159.79 rows=51 width=113) (actual time=0.025..0.025 rows=51.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 14kB
              Buffers: shared hit=23
              ->  Subquery Scan on m  (cost=0.42..159.79 rows=51 width=113) (actual time=0.005..0.019 rows=51.00 loops=1)
                    Buffers: shared hit=23
                    ->  Limit  (cost=0.42..159.28 rows=51 width=129) (actual time=0.005..0.017 rows=51.00 loops=1)
                          Buffers: shared hit=23
                          ->  Index Scan Backward using meals_user_day on meals m_1  (cost=0.42..9983.37 rows=3205 width=129) (actual time=0.004..0.014 rows=51.00 loops=1)
                                Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (ROW(day, occurred_at, id) < ROW('2025-12-30'::date, '2025-12-30 17:42:00+00'::timestamp with time zone, '019b705a-3a40-77ab-bd3b-21cef85451fe'::uuid)))
                                Index Searches: 1
                                Buffers: shared hit=23
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.001..0.001 rows=1.00 loops=51)
                Buffers: shared hit=154
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.001 rows=2.00 loops=51)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 51
                      Buffers: shared hit=154
Planning:
  Buffers: shared hit=6
Planning Time: 0.114 ms
Execution Time: 0.389 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=234.38..234.38 rows=2 width=199) (actual time=0.268..0.273 rows=168.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 41kB
  Buffers: shared hit=599
  ->  Nested Loop  (cost=0.71..234.37 rows=2 width=199) (actual time=0.011..0.206 rows=168.00 loops=1)
        Buffers: shared hit=599
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..217.67 rows=2 width=56) (actual time=0.007..0.062 rows=168.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b6f63-0900-7b03-b207-9d37bc2b2139,019b6b0b-95c0-784c-9522-071cddba5f3a,019b6a57-39e0-7eea-8a11-6dc46e951e36,019b6753-6fc0-7218-916f-203226b3d9a4,019b65e7-f8e0-75e2-b8e5-0da35867319b,019b6526-cbc0-72c2-b7e7-1d91a4cd3ed4,019b6243-f720-7a78-839e-ae34b4a2806d,019b60f3-f780-7fcd-a796-a61c4966ca42,019b5fc8-96e0-7cb2-9310-1e0563973882,019b5d22-2f00-7cc6-aa75-e405a32387cf,019b5bdc-4180-761e-affc-3dc87ab7517a,019b5ad0-01a0-7a05-8e72-f9ac75edef88,019b57d5-5f40-76ea-98b6-c6d07e844047,019b56b4-10c0-71a3-b402-4f58b4fa6520,019b558d-4400-70de-8614-7e0100b971da,019b52d1-cd80-7b99-8f3a-9e27fc9b3cea,019b518b-e000-75c6-a856-416e50f2526a,019b5074-a3a0-74bc-a008-d69d8a159c33,019b4db8-42c0-736f-8cf1-0227ed022e4f,019b4c34-13c0-73f2-9780-db7b9aded38f,019b4b36-79e0-7c2b-9c9f-c610dce2a6f2,019b4885-1580-7fd7-8ad7-a593c4ed39e8,019b4730-8200-7756-a1f3-467ff2ae14fb,019b4607-e080-7a09-97bf-ca225aa227b3,019b433b-ef40-788d-9788-09c5d4931827,019b4219-b660-7a99-b3fb-1c114513aaeb,019b4124-59e0-70a1-b3b9-660110c0e6e6,019b3e45-2ec0-7518-b30a-81f6331cc1da,019b3cf6-1980-724c-859f-98e8147a7f73,019b3bb9-53c0-7d3d-b209-685ce0611ab9,019b391f-bd20-7586-9334-a9a68afe5f38,019b36b0-43c0-709f-bffe-d95f5b3c2214,019b33d8-6ba0-7d5d-a15f-366011d7e742,019b32a5-b800-75e9-9156-d1b483f6f7b3,019b3189-e7c0-7f73-b9a9-e7d14881a4f0,019b2eab-a700-7239-9180-27b68f93b659,019b2d5a-bd00-73f4-bc29-33d7bf53897f,019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019b2462-9880-7436-9884-781896842a6f,019b22ec-2520-7624-ad7a-10466fa5dc70,019b21fb-5c80-7575-916e-bfa8218e622f,019b1f4f-7660-759b-a762-9c02f93fa77d,019b1dda-d7c0-77d0-9ac4-e3bc25c08466,019b1ce9-24c0-7b7f-a3c9-6a15288acffd,019b1a4b-e4a0-7235-8bbc-322cb432b62a,019b18e0-6dc0-7b55-98e3-95d5e77c7ff8}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 21
              Buffers: shared hit=95
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=168)
              Index Cond: (id = e.food_id)
              Index Searches: 168
              Buffers: shared hit=504
Planning:
  Buffers: shared hit=6
Planning Time: 0.102 ms
Execution Time: 0.303 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=36.57..36.57 rows=1 width=68) (actual time=0.021..0.021 rows=5.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=25
  ->  Nested Loop  (cost=0.57..36.56 rows=1 width=68) (actual time=0.011..0.019 rows=5.00 loops=1)
        Buffers: shared hit=25
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..28.25 rows=1 width=48) (actual time=0.008..0.012 rows=5.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b6c7d-7540-7151-96af-82218b27394d,019b3796-0fe0-7c59-b819-a05bb0ec588f,019b2c44-6b00-71cb-8d7a-e4d2d4655c04,019b280e-d7a0-7748-b93e-8e26fe0381f5}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 3
              Buffers: shared hit=10
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.001..0.001 rows=1.00 loops=5)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 5
              Buffers: shared hit=15
Planning:
  Buffers: shared hit=6
Planning Time: 0.079 ms
Execution Time: 0.030 ms
```

## Meals with a common Food

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.015..0.016 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.026 ms
Execution Time: 0.022 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND true AND 
    m.id IN (
        SELECT e.meal_id FROM food_entries e
        WHERE e.user_id = %(user)s AND e.food_id = %(food_id)s
    )

    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Nested Loop Left Join  (cost=152.87..165.37 rows=1 width=125) (actual time=3.725..3.853 rows=51.00 loops=1)
  Buffers: shared hit=5671
  ->  Limit  (cost=152.59..152.60 rows=1 width=129) (actual time=3.704..3.711 rows=51.00 loops=1)
        Buffers: shared hit=5517
        ->  Sort  (cost=152.59..152.60 rows=1 width=129) (actual time=3.704..3.707 rows=51.00 loops=1)
              Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
              Sort Method: top-N heapsort  Memory: 36kB
              Buffers: shared hit=5517
              ->  Nested Loop  (cost=9.23..152.58 rows=1 width=129) (actual time=0.477..3.352 rows=1375.00 loops=1)
                    Buffers: shared hit=5517
                    ->  HashAggregate  (cost=8.81..8.98 rows=17 width=16) (actual time=0.463..0.647 rows=1375.00 loops=1)
                          Group Key: e.meal_id
                          Batches: 1  Memory Usage: 145kB
                          Buffers: shared hit=17
                          ->  Index Only Scan using food_entries_user_food on food_entries e  (cost=0.42..8.77 rows=17 width=16) (actual time=0.014..0.162 rows=1730.00 loops=1)
                                Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (food_id = '01856aa0-c800-7905-a3f4-d8399428f612'::uuid))
                                Heap Fetches: 0
                                Index Searches: 1
                                Buffers: shared hit=17
                    ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=113) (actual time=0.002..0.002 rows=1.00 loops=1375)
                          Index Cond: (id = e.meal_id)
                          Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1375
                          Buffers: shared hit=5500
  ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.000..0.000 rows=0.00 loops=51)
        Index Cond: (id = m.restaurant_id)
        Index Searches: 0
  SubPlan 1
    ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.002..0.002 rows=1.00 loops=51)
          Buffers: shared hit=154
          ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.001 rows=2.02 loops=51)
                Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                Heap Fetches: 0
                Index Searches: 51
                Buffers: shared hit=154
Planning:
  Buffers: shared hit=38
Planning Time: 0.338 ms
Execution Time: 3.897 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=253.40..253.41 rows=2 width=199) (actual time=0.501..0.508 rows=194.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 43kB
  Buffers: shared hit=732
  ->  Nested Loop  (cost=0.71..253.39 rows=2 width=199) (actual time=0.019..0.444 rows=194.00 loops=1)
        Buffers: shared hit=732
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..236.69 rows=2 width=56) (actual time=0.012..0.137 rows=194.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b6f63-0900-7b03-b207-9d37bc2b2139,019b6b0b-95c0-784c-9522-071cddba5f3a,019b6753-6fc0-7218-916f-203226b3d9a4,019b6526-cbc0-72c2-b7e7-1d91a4cd3ed4,019b60f3-f780-7fcd-a796-a61c4966ca42,019b5fc8-96e0-7cb2-9310-1e0563973882,019b5bdc-4180-761e-affc-3dc87ab7517a,019b56b4-10c0-71a3-b402-4f58b4fa6520,019b558d-4400-70de-8614-7e0100b971da,019b52d1-cd80-7b99-8f3a-9e27fc9b3cea,019b5074-a3a0-74bc-a008-d69d8a159c33,019b4885-1580-7fd7-8ad7-a593c4ed39e8,019b4219-b660-7a99-b3fb-1c114513aaeb,019b4124-59e0-70a1-b3b9-660110c0e6e6,019b3e45-2ec0-7518-b30a-81f6331cc1da,019b391f-bd20-7586-9334-a9a68afe5f38,019b36b0-43c0-709f-bffe-d95f5b3c2214,019b33d8-6ba0-7d5d-a15f-366011d7e742,019b32a5-b800-75e9-9156-d1b483f6f7b3,019b3189-e7c0-7f73-b9a9-e7d14881a4f0,019b2eab-a700-7239-9180-27b68f93b659,019b2d5a-bd00-73f4-bc29-33d7bf53897f,019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019b21fb-5c80-7575-916e-bfa8218e622f,019b1f4f-7660-759b-a762-9c02f93fa77d,019b1dda-d7c0-77d0-9ac4-e3bc25c08466,019b17a8-3be0-74c1-b0d1-f60316e5f7a3,019b13be-a5a0-7e38-ab4a-d6bb79d8bbea,019b12a1-eb00-7c1d-8fdf-a3a502117d45,019b0fea-1e00-708f-b019-47f7e754959c,019b0e65-04a0-722e-b551-ebc7519b6080,019b008d-ed60-7e02-be5a-501354af74b1,019afb2f-b880-7eeb-807c-1b1e968bfe70,019af9f2-0860-70af-8bfb-f9b5211dcaad,019af643-f480-707d-8a56-d59d0f2a0e14,019af3c4-eac0-78f4-a8fc-925fa27b7625,019af0f6-3a60-7baa-8088-664a4bc34c20,019aef9a-53e0-7cd7-ad15-14db8125e790,019aea5d-fee0-7318-ac9d-07d8aa56d3b6,019ae55c-41e0-7d74-8e60-d3a882b46c4a,019ae43a-0900-7880-b7a9-5cf30ad347c4,019ae1a7-c560-7243-8e14-d759257fddfb,019adefc-c9a0-7709-906d-34fe67f29214,019ad72d-46a0-733c-83e4-30c565f2598a,019ad5b6-d340-773c-a080-a74de8e85bf2,019ad087-4f80-725c-9011-c5f24b61dfc6,019acf8a-a000-7d25-a3cb-e8a57babfe2f,019accfc-f040-7d7c-9649-93dddda508b0,019aca79-52a0-714c-88ea-ab9e5890cd0b,019ac7ce-56e0-75fe-a686-bb901e7af667}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 39
              Buffers: shared hit=150
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=194)
              Index Cond: (id = e.food_id)
              Index Searches: 194
              Buffers: shared hit=582
Planning:
  Buffers: shared hit=6
Planning Time: 0.209 ms
Execution Time: 0.546 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=14.37..14.38 rows=1 width=68) (actual time=0.003..0.003 rows=0.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  ->  Nested Loop  (cost=0.57..14.36 rows=1 width=68) (actual time=0.001..0.002 rows=0.00 loops=1)
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..6.06 rows=1 width=48) (actual time=0.001..0.001 rows=0.00 loops=1)
              Index Cond: (meal_id = ANY ('{}'::uuid[]))
              Index Searches: 0
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (never executed)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 0
Planning:
  Buffers: shared hit=6
Planning Time: 0.139 ms
Execution Time: 0.017 ms
```

## Meals with a rare Food

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.010 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.041 ms
Execution Time: 0.017 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND true AND 
    m.id IN (
        SELECT e.meal_id FROM food_entries e
        WHERE e.user_id = %(user)s AND e.food_id = %(food_id)s
    )

    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Nested Loop Left Join  (cost=17.19..29.69 rows=1 width=125) (actual time=0.037..0.053 rows=5.00 loops=1)
  Buffers: shared hit=40
  ->  Limit  (cost=16.91..16.92 rows=1 width=129) (actual time=0.029..0.030 rows=5.00 loops=1)
        Buffers: shared hit=24
        ->  Sort  (cost=16.91..16.92 rows=1 width=129) (actual time=0.028..0.029 rows=5.00 loops=1)
              Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
              Sort Method: quicksort  Memory: 25kB
              Buffers: shared hit=24
              ->  Nested Loop  (cost=8.87..16.90 rows=1 width=129) (actual time=0.014..0.025 rows=5.00 loops=1)
                    Buffers: shared hit=24
                    ->  HashAggregate  (cost=8.45..8.46 rows=1 width=16) (actual time=0.008..0.009 rows=5.00 loops=1)
                          Group Key: e.meal_id
                          Batches: 1  Memory Usage: 32kB
                          Buffers: shared hit=4
                          ->  Index Only Scan using food_entries_user_food on food_entries e  (cost=0.42..8.45 rows=1 width=16) (actual time=0.005..0.006 rows=5.00 loops=1)
                                Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (food_id = '01856aa0-c800-758b-8f1d-a2a2cc29798f'::uuid))
                                Heap Fetches: 0
                                Index Searches: 1
                                Buffers: shared hit=4
                    ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=113) (actual time=0.002..0.002 rows=1.00 loops=5)
                          Index Cond: (id = e.meal_id)
                          Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 5
                          Buffers: shared hit=20
  ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.000..0.000 rows=0.00 loops=5)
        Index Cond: (id = m.restaurant_id)
        Index Searches: 0
  SubPlan 1
    ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.003..0.003 rows=1.00 loops=5)
          Buffers: shared hit=16
          ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.002..0.003 rows=2.20 loops=5)
                Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                Heap Fetches: 0
                Index Searches: 5
                Buffers: shared hit=16
Planning:
  Buffers: shared hit=38
Planning Time: 0.339 ms
Execution Time: 0.083 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=34.88..34.89 rows=1 width=199) (actual time=0.071..0.072 rows=20.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 26kB
  Buffers: shared hit=80
  ->  Nested Loop  (cost=0.71..34.87 rows=1 width=199) (actual time=0.014..0.063 rows=20.00 loops=1)
        Buffers: shared hit=80
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..26.53 rows=1 width=56) (actual time=0.007..0.022 rows=20.00 loops=1)
              Index Cond: (meal_id = ANY ('{01976e5b-80e0-70cc-af54-cf00a1c91161,0192e79b-7d20-7b8b-9141-6a60421673c6,0190d7ab-82e0-73c0-8d14-0c600c317537,01891390-20c0-7472-aa2f-158875f7c6a1,018821cc-a600-7580-bebe-3cf5cd1af433}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 5
              Buffers: shared hit=20
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=20)
              Index Cond: (id = e.food_id)
              Index Searches: 20
              Buffers: shared hit=60
Planning:
  Buffers: shared hit=6
Planning Time: 0.136 ms
Execution Time: 0.092 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=14.37..14.38 rows=1 width=68) (actual time=0.003..0.003 rows=0.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  ->  Nested Loop  (cost=0.57..14.36 rows=1 width=68) (actual time=0.001..0.001 rows=0.00 loops=1)
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..6.06 rows=1 width=48) (actual time=0.001..0.001 rows=0.00 loops=1)
              Index Cond: (meal_id = ANY ('{}'::uuid[]))
              Index Searches: 0
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (never executed)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 0
Planning:
  Buffers: shared hit=6
Planning Time: 0.118 ms
Execution Time: 0.015 ms
```

## One Meal

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.011 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.032 ms
Execution Time: 0.018 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND m.id = %(id)s
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Incremental Sort  (cost=21.24..21.28 rows=2 width=125) (actual time=0.021..0.022 rows=1.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Presorted Key: m.day, m.occurred_at
  Full-sort Groups: 1  Sort Method: quicksort  Average Memory: 25kB  Peak Memory: 25kB
  Buffers: shared hit=8
  ->  Nested Loop Left Join  (cost=8.73..21.23 rows=1 width=125) (actual time=0.018..0.018 rows=1.00 loops=1)
        Buffers: shared hit=8
        ->  Limit  (cost=8.45..8.46 rows=1 width=129) (actual time=0.008..0.008 rows=1.00 loops=1)
              Buffers: shared hit=4
              ->  Sort  (cost=8.45..8.46 rows=1 width=129) (actual time=0.007..0.008 rows=1.00 loops=1)
                    Sort Key: m.day DESC, m.occurred_at DESC
                    Sort Method: quicksort  Memory: 25kB
                    Buffers: shared hit=4
                    ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=129) (actual time=0.005..0.006 rows=1.00 loops=1)
                          Index Cond: (id = '019b7199-bf20-78a0-96d4-3ce7dcd56963'::uuid)
                          Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1
                          Buffers: shared hit=4
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.000..0.000 rows=0.00 loops=1)
              Index Cond: (id = m.restaurant_id)
              Index Searches: 0
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.007..0.007 rows=1.00 loops=1)
                Buffers: shared hit=4
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.004..0.005 rows=3.00 loops=1)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 1
                      Buffers: shared hit=4
Planning:
  Buffers: shared hit=6
Planning Time: 0.192 ms
Execution Time: 0.048 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=16.86..16.87 rows=1 width=199) (actual time=0.023..0.023 rows=5.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=19
  ->  Nested Loop  (cost=0.71..16.85 rows=1 width=199) (actual time=0.010..0.019 rows=5.00 loops=1)
        Buffers: shared hit=19
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..8.51 rows=1 width=56) (actual time=0.005..0.006 rows=5.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b7199-bf20-78a0-96d4-3ce7dcd56963}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 1
              Buffers: shared hit=4
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=5)
              Index Cond: (id = e.food_id)
              Index Searches: 5
              Buffers: shared hit=15
Planning:
  Buffers: shared hit=6
Planning Time: 0.166 ms
Execution Time: 0.041 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=14.37..14.38 rows=1 width=68) (actual time=0.002..0.003 rows=0.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  ->  Nested Loop  (cost=0.57..14.36 rows=1 width=68) (actual time=0.001..0.001 rows=0.00 loops=1)
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..6.06 rows=1 width=48) (actual time=0.001..0.001 rows=0.00 loops=1)
              Index Cond: (meal_id = ANY ('{}'::uuid[]))
              Index Searches: 0
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (never executed)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 0
Planning:
  Buffers: shared hit=6
Planning Time: 0.101 ms
Execution Time: 0.013 ms
```

## Meal Days newest first

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.011 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.030 ms
Execution Time: 0.017 ms
```

```sql
SELECT DISTINCT m.day FROM meals m
WHERE m.user_id = %(user)s AND true
ORDER BY m.day DESC
LIMIT %(limit)s

```

```
Limit  (cost=0.42..5.53 rows=21 width=4) (actual time=0.006..0.019 rows=21.00 loops=1)
  Buffers: shared hit=5
  ->  Unique  (cost=0.42..252.58 rows=1037 width=4) (actual time=0.006..0.018 rows=21.00 loops=1)
        Buffers: shared hit=5
        ->  Index Only Scan Backward using meals_user_day on meals m  (cost=0.42..244.56 rows=3208 width=4) (actual time=0.006..0.013 rows=61.00 loops=1)
              Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Heap Fetches: 0
              Index Searches: 1
              Buffers: shared hit=5
Planning Time: 0.037 ms
Execution Time: 0.027 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND m.day = ANY(%(days)s)
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=646.17..646.31 rows=58 width=125) (actual time=0.634..0.637 rows=60.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 30kB
  Buffers: shared hit=244
  ->  Hash Right Join  (cost=306.62..644.47 rows=58 width=125) (actual time=0.083..0.576 rows=60.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=244
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.003..0.219 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=305.90..305.90 rows=58 width=113) (actual time=0.069..0.070 rows=60.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 15kB
              Buffers: shared hit=25
              ->  Subquery Scan on m  (cost=305.17..305.90 rows=58 width=113) (actual time=0.052..0.060 rows=60.00 loops=1)
                    Buffers: shared hit=25
                    ->  Sort  (cost=305.17..305.32 rows=58 width=129) (actual time=0.051..0.054 rows=60.00 loops=1)
                          Sort Key: m_1.day DESC, m_1.occurred_at DESC, m_1.id DESC
                          Sort Method: quicksort  Memory: 30kB
                          Buffers: shared hit=25
                          ->  Bitmap Heap Scan on meals m_1  (cost=89.11..303.47 rows=58 width=129) (actual time=0.018..0.032 rows=60.00 loops=1)
                                Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-30,2025-12-29,2025-12-28,2025-12-27,2025-12-26,2025-12-25,2025-12-24,2025-12-23,2025-12-22,2025-12-21,2025-12-20,2025-12-19,2025-12-18,2025-12-17,2025-12-16,2025-12-15,2025-12-14,2025-12-13,2025-12-12,2025-12-11}'::date[])))
                                Heap Blocks: exact=21
                                Buffers: shared hit=25
                                ->  Bitmap Index Scan on meals_user_day  (cost=0.00..89.05 rows=58 width=0) (actual time=0.011..0.011 rows=60.00 loops=1)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-30,2025-12-29,2025-12-28,2025-12-27,2025-12-26,2025-12-25,2025-12-24,2025-12-23,2025-12-22,2025-12-21,2025-12-20,2025-12-19,2025-12-18,2025-12-17,2025-12-16,2025-12-15,2025-12-14,2025-12-13,2025-12-12,2025-12-11}'::date[])))
                                      Index Searches: 1
                                      Buffers: shared hit=4
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.002..0.002 rows=1.00 loops=60)
                Buffers: shared hit=181
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.001 rows=2.00 loops=60)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 60
                      Buffers: shared hit=181
Planning:
  Buffers: shared hit=6
Planning Time: 0.165 ms
Execution Time: 0.679 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=275.93..275.93 rows=2 width=199) (actual time=1.078..1.085 rows=201.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 44kB
  Buffers: shared hit=719
  ->  Nested Loop  (cost=0.71..275.92 rows=2 width=199) (actual time=0.017..1.029 rows=201.00 loops=1)
        Buffers: shared hit=719
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..259.22 rows=2 width=56) (actual time=0.012..0.743 rows=201.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b7199-bf20-78a0-96d4-3ce7dcd56963,019b705a-3a40-77ab-bd3b-21cef85451fe,019b6f63-0900-7b03-b207-9d37bc2b2139,019b6b0b-95c0-784c-9522-071cddba5f3a,019b6a57-39e0-7eea-8a11-6dc46e951e36,019b6753-6fc0-7218-916f-203226b3d9a4,019b65e7-f8e0-75e2-b8e5-0da35867319b,019b6526-cbc0-72c2-b7e7-1d91a4cd3ed4,019b6243-f720-7a78-839e-ae34b4a2806d,019b60f3-f780-7fcd-a796-a61c4966ca42,019b5fc8-96e0-7cb2-9310-1e0563973882,019b5d22-2f00-7cc6-aa75-e405a32387cf,019b5bdc-4180-761e-affc-3dc87ab7517a,019b5ad0-01a0-7a05-8e72-f9ac75edef88,019b57d5-5f40-76ea-98b6-c6d07e844047,019b56b4-10c0-71a3-b402-4f58b4fa6520,019b558d-4400-70de-8614-7e0100b971da,019b52d1-cd80-7b99-8f3a-9e27fc9b3cea,019b518b-e000-75c6-a856-416e50f2526a,019b5074-a3a0-74bc-a008-d69d8a159c33,019b4db8-42c0-736f-8cf1-0227ed022e4f,019b4c34-13c0-73f2-9780-db7b9aded38f,019b4b36-79e0-7c2b-9c9f-c610dce2a6f2,019b4885-1580-7fd7-8ad7-a593c4ed39e8,019b4730-8200-7756-a1f3-467ff2ae14fb,019b4607-e080-7a09-97bf-ca225aa227b3,019b433b-ef40-788d-9788-09c5d4931827,019b4219-b660-7a99-b3fb-1c114513aaeb,019b4124-59e0-70a1-b3b9-660110c0e6e6,019b3e45-2ec0-7518-b30a-81f6331cc1da,019b3cf6-1980-724c-859f-98e8147a7f73,019b3bb9-53c0-7d3d-b209-685ce0611ab9,019b391f-bd20-7586-9334-a9a68afe5f38,019b36b0-43c0-709f-bffe-d95f5b3c2214,019b33d8-6ba0-7d5d-a15f-366011d7e742,019b32a5-b800-75e9-9156-d1b483f6f7b3,019b3189-e7c0-7f73-b9a9-e7d14881a4f0,019b2eab-a700-7239-9180-27b68f93b659,019b2d5a-bd00-73f4-bc29-33d7bf53897f,019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019b2462-9880-7436-9884-781896842a6f,019b22ec-2520-7624-ad7a-10466fa5dc70,019b21fb-5c80-7575-916e-bfa8218e622f,019b1f4f-7660-759b-a762-9c02f93fa77d,019b1dda-d7c0-77d0-9ac4-e3bc25c08466,019b1ce9-24c0-7b7f-a3c9-6a15288acffd,019b1a4b-e4a0-7235-8bbc-322cb432b62a,019b18e0-6dc0-7b55-98e3-95d5e77c7ff8,019b17a8-3be0-74c1-b0d1-f60316e5f7a3,019b14e7-4720-7c2e-b12a-52fcf19427ee,019b13be-a5a0-7e38-ab4a-d6bb79d8bbea,019b12a1-eb00-7c1d-8fdf-a3a502117d45,019b0fea-1e00-708f-b019-47f7e754959c,019b0e65-04a0-722e-b551-ebc7519b6080,019b0d6b-1440-758d-9aae-1dd7bc72c1eb}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 27
              Buffers: shared hit=116
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=201)
              Index Cond: (id = e.food_id)
              Index Searches: 201
              Buffers: shared hit=603
Planning:
  Buffers: shared hit=6
Planning Time: 0.172 ms
Execution Time: 1.120 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=36.57..36.57 rows=1 width=68) (actual time=0.022..0.022 rows=5.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=25
  ->  Nested Loop  (cost=0.57..36.56 rows=1 width=68) (actual time=0.008..0.019 rows=5.00 loops=1)
        Buffers: shared hit=25
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..28.25 rows=1 width=48) (actual time=0.005..0.009 rows=5.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b6c7d-7540-7151-96af-82218b27394d,019b3796-0fe0-7c59-b819-a05bb0ec588f,019b2c44-6b00-71cb-8d7a-e4d2d4655c04,019b280e-d7a0-7748-b93e-8e26fe0381f5}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 3
              Buffers: shared hit=10
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.001..0.001 rows=1.00 loops=5)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 5
              Buffers: shared hit=15
Planning:
  Buffers: shared hit=6
Planning Time: 0.109 ms
Execution Time: 0.034 ms
```

## Meal Days next page

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.010 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.029 ms
Execution Time: 0.016 ms
```

```sql
SELECT DISTINCT m.day FROM meals m
WHERE m.user_id = %(user)s AND true AND m.day < %(cursor_day)s
ORDER BY m.day DESC
LIMIT %(limit)s

```

```
Limit  (cost=0.42..5.61 rows=21 width=4) (actual time=0.010..0.028 rows=21.00 loops=1)
  Buffers: shared hit=5
  ->  Unique  (cost=0.42..256.47 rows=1037 width=4) (actual time=0.009..0.026 rows=21.00 loops=1)
        Buffers: shared hit=5
        ->  Index Only Scan Backward using meals_user_day on meals m  (cost=0.42..248.46 rows=3202 width=4) (actual time=0.009..0.018 rows=61.00 loops=1)
              Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day < '2025-12-29'::date))
              Heap Fetches: 0
              Index Searches: 1
              Buffers: shared hit=5
Planning Time: 0.066 ms
Execution Time: 0.039 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND m.day = ANY(%(days)s)
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=646.17..646.31 rows=58 width=125) (actual time=0.658..0.662 rows=60.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 30kB
  Buffers: shared hit=244
  ->  Hash Right Join  (cost=306.62..644.47 rows=58 width=125) (actual time=0.091..0.639 rows=60.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=244
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.003..0.258 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=305.90..305.90 rows=58 width=113) (actual time=0.073..0.074 rows=60.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 15kB
              Buffers: shared hit=25
              ->  Subquery Scan on m  (cost=305.17..305.90 rows=58 width=113) (actual time=0.055..0.063 rows=60.00 loops=1)
                    Buffers: shared hit=25
                    ->  Sort  (cost=305.17..305.32 rows=58 width=129) (actual time=0.054..0.057 rows=60.00 loops=1)
                          Sort Key: m_1.day DESC, m_1.occurred_at DESC, m_1.id DESC
                          Sort Method: quicksort  Memory: 30kB
                          Buffers: shared hit=25
                          ->  Bitmap Heap Scan on meals m_1  (cost=89.11..303.47 rows=58 width=129) (actual time=0.020..0.034 rows=60.00 loops=1)
                                Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-28,2025-12-27,2025-12-26,2025-12-25,2025-12-24,2025-12-23,2025-12-22,2025-12-21,2025-12-20,2025-12-19,2025-12-18,2025-12-17,2025-12-16,2025-12-15,2025-12-14,2025-12-13,2025-12-12,2025-12-11,2025-12-10,2025-12-09}'::date[])))
                                Heap Blocks: exact=21
                                Buffers: shared hit=25
                                ->  Bitmap Index Scan on meals_user_day  (cost=0.00..89.05 rows=58 width=0) (actual time=0.011..0.011 rows=60.00 loops=1)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-28,2025-12-27,2025-12-26,2025-12-25,2025-12-24,2025-12-23,2025-12-22,2025-12-21,2025-12-20,2025-12-19,2025-12-18,2025-12-17,2025-12-16,2025-12-15,2025-12-14,2025-12-13,2025-12-12,2025-12-11,2025-12-10,2025-12-09}'::date[])))
                                      Index Searches: 1
                                      Buffers: shared hit=4
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.002..0.002 rows=1.00 loops=60)
                Buffers: shared hit=181
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.001 rows=2.00 loops=60)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 60
                      Buffers: shared hit=181
Planning:
  Buffers: shared hit=6
Planning Time: 0.187 ms
Execution Time: 0.702 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=280.43..280.44 rows=2 width=199) (actual time=0.607..0.615 rows=195.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 43kB
  Buffers: shared hit=702
  ->  Nested Loop  (cost=0.71..280.42 rows=2 width=199) (actual time=0.022..0.508 rows=195.00 loops=1)
        Buffers: shared hit=702
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..263.72 rows=2 width=56) (actual time=0.015..0.133 rows=195.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b6753-6fc0-7218-916f-203226b3d9a4,019b65e7-f8e0-75e2-b8e5-0da35867319b,019b6526-cbc0-72c2-b7e7-1d91a4cd3ed4,019b6243-f720-7a78-839e-ae34b4a2806d,019b60f3-f780-7fcd-a796-a61c4966ca42,019b5fc8-96e0-7cb2-9310-1e0563973882,019b5d22-2f00-7cc6-aa75-e405a32387cf,019b5bdc-4180-761e-affc-3dc87ab7517a,019b5ad0-01a0-7a05-8e72-f9ac75edef88,019b57d5-5f40-76ea-98b6-c6d07e844047,019b56b4-10c0-71a3-b402-4f58b4fa6520,019b558d-4400-70de-8614-7e0100b971da,019b52d1-cd80-7b99-8f3a-9e27fc9b3cea,019b518b-e000-75c6-a856-416e50f2526a,019b5074-a3a0-74bc-a008-d69d8a159c33,019b4db8-42c0-736f-8cf1-0227ed022e4f,019b4c34-13c0-73f2-9780-db7b9aded38f,019b4b36-79e0-7c2b-9c9f-c610dce2a6f2,019b4885-1580-7fd7-8ad7-a593c4ed39e8,019b4730-8200-7756-a1f3-467ff2ae14fb,019b4607-e080-7a09-97bf-ca225aa227b3,019b433b-ef40-788d-9788-09c5d4931827,019b4219-b660-7a99-b3fb-1c114513aaeb,019b4124-59e0-70a1-b3b9-660110c0e6e6,019b3e45-2ec0-7518-b30a-81f6331cc1da,019b3cf6-1980-724c-859f-98e8147a7f73,019b3bb9-53c0-7d3d-b209-685ce0611ab9,019b391f-bd20-7586-9334-a9a68afe5f38,019b36b0-43c0-709f-bffe-d95f5b3c2214,019b33d8-6ba0-7d5d-a15f-366011d7e742,019b32a5-b800-75e9-9156-d1b483f6f7b3,019b3189-e7c0-7f73-b9a9-e7d14881a4f0,019b2eab-a700-7239-9180-27b68f93b659,019b2d5a-bd00-73f4-bc29-33d7bf53897f,019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019b2462-9880-7436-9884-781896842a6f,019b22ec-2520-7624-ad7a-10466fa5dc70,019b21fb-5c80-7575-916e-bfa8218e622f,019b1f4f-7660-759b-a762-9c02f93fa77d,019b1dda-d7c0-77d0-9ac4-e3bc25c08466,019b1ce9-24c0-7b7f-a3c9-6a15288acffd,019b1a4b-e4a0-7235-8bbc-322cb432b62a,019b18e0-6dc0-7b55-98e3-95d5e77c7ff8,019b17a8-3be0-74c1-b0d1-f60316e5f7a3,019b14e7-4720-7c2e-b12a-52fcf19427ee,019b13be-a5a0-7e38-ab4a-d6bb79d8bbea,019b12a1-eb00-7c1d-8fdf-a3a502117d45,019b0fea-1e00-708f-b019-47f7e754959c,019b0e65-04a0-722e-b551-ebc7519b6080,019b0d6b-1440-758d-9aae-1dd7bc72c1eb,019b0aac-dea0-781f-945a-74837cf353b3,019b093b-e980-759e-9a95-0e0d50db9a6c,019b0852-73e0-7f67-b218-b20e543088b3,019b057a-9bc0-73c0-8999-ff07e8372ac4,019b0408-bc40-752f-973d-840a08efea64,019b034f-cc80-7f3a-b6b9-c29028544bea}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 28
              Buffers: shared hit=117
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=195)
              Index Cond: (id = e.food_id)
              Index Searches: 195
              Buffers: shared hit=585
Planning:
  Buffers: shared hit=6
Planning Time: 0.232 ms
Execution Time: 0.649 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=30.51..30.51 rows=1 width=68) (actual time=0.025..0.026 rows=4.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=19
  ->  Nested Loop  (cost=0.57..30.50 rows=1 width=68) (actual time=0.013..0.022 rows=4.00 loops=1)
        Buffers: shared hit=19
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..22.19 rows=1 width=48) (actual time=0.006..0.009 rows=4.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b3796-0fe0-7c59-b819-a05bb0ec588f,019b2c44-6b00-71cb-8d7a-e4d2d4655c04,019b280e-d7a0-7748-b93e-8e26fe0381f5}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 2
              Buffers: shared hit=7
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.002..0.003 rows=1.00 loops=4)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 4
              Buffers: shared hit=12
Planning:
  Buffers: shared hit=6
Planning Time: 0.131 ms
Execution Time: 0.039 ms
```

## Meal Days filtered by Food

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.021..0.022 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.023 ms
Execution Time: 0.028 ms
```

```sql
        SELECT DISTINCT m.day FROM meals m
        WHERE m.user_id = %(user)s AND true AND 
(
    m.id IN (
        SELECT e.meal_id FROM food_entries e
        JOIN foods f ON f.id = e.food_id
        WHERE e.user_id = %(user)s AND f.user_id = %(user)s
          AND lower(f.name) LIKE lower(%(contains)s) ESCAPE '\'
    )
    OR m.id IN (
        SELECT mr.meal_id FROM meal_restaurants mr
        JOIN restaurants r ON r.id = mr.restaurant_id
        WHERE mr.user_id = %(user)s AND r.user_id = %(user)s
          AND lower(r.name) LIKE lower(%(contains)s) ESCAPE '\'
    )
)

        ORDER BY m.day DESC
        LIMIT %(limit)s

```

```
Limit  (cost=168.88..174.62 rows=21 width=4) (actual time=0.282..0.327 rows=21.00 loops=1)
  Buffers: shared hit=62
  ->  Unique  (cost=168.88..435.08 rows=974 width=4) (actual time=0.282..0.325 rows=21.00 loops=1)
        Buffers: shared hit=62
        ->  Index Only Scan Backward using meals_user_day on meals m  (cost=168.88..429.06 rows=2406 width=4) (actual time=0.281..0.321 rows=25.00 loops=1)
              Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Filter: ((ANY (id = (hashed SubPlan 1).col1)) OR (ANY (id = (hashed SubPlan 2).col1)))
              Rows Removed by Filter: 206
              Heap Fetches: 0
              Index Searches: 1
              Buffers: shared hit=62
              SubPlan 1
                ->  Nested Loop  (cost=65.74..132.78 rows=388 width=16) (actual time=0.150..0.238 rows=320.00 loops=1)
                      Buffers: shared hit=45
                      ->  Bitmap Heap Scan on foods f  (cost=65.31..93.14 rows=8 width=16) (actual time=0.142..0.150 rows=9.00 loops=1)
                            Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (lower(name) ~~ '%chicken%'::text))
                            Heap Blocks: exact=2
                            Buffers: shared hit=17
                            ->  BitmapAnd  (cost=65.31..65.31 rows=8 width=0) (actual time=0.137..0.137 rows=0.00 loops=1)
                                  Buffers: shared hit=15
                                  ->  Bitmap Index Scan on foods_user_name_key  (cost=0.00..13.79 rows=200 width=0) (actual time=0.009..0.009 rows=200.00 loops=1)
                                        Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                        Index Searches: 1
                                        Buffers: shared hit=4
                                  ->  Bitmap Index Scan on foods_name_trgm  (cost=0.00..51.27 rows=762 width=0) (actual time=0.126..0.126 rows=631.00 loops=1)
                                        Index Cond: (lower(name) ~~ '%chicken%'::text)
                                        Index Searches: 1
                                        Buffers: shared hit=11
                      ->  Index Only Scan using food_entries_user_food on food_entries e  (cost=0.42..4.94 rows=1 width=32) (actual time=0.003..0.007 rows=35.56 loops=9)
                            Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (food_id = f.id))
                            Heap Fetches: 0
                            Index Searches: 9
                            Buffers: shared hit=28
              SubPlan 2
                ->  Nested Loop  (cost=26.63..34.68 rows=13 width=16) (actual time=0.008..0.008 rows=0.00 loops=1)
                      Buffers: shared hit=11
                      ->  Bitmap Heap Scan on restaurants r  (cost=26.21..30.23 rows=1 width=16) (actual time=0.008..0.008 rows=0.00 loops=1)
                            Recheck Cond: (lower(name) ~~ '%chicken%'::text)
                            Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                            Buffers: shared hit=11
                            ->  Bitmap Index Scan on restaurants_name_trgm  (cost=0.00..26.21 rows=1 width=0) (actual time=0.006..0.006 rows=0.00 loops=1)
                                  Index Cond: (lower(name) ~~ '%chicken%'::text)
                                  Index Searches: 1
                                  Buffers: shared hit=11
                      ->  Index Only Scan using meal_restaurants_user_restaurant on meal_restaurants mr  (cost=0.41..4.43 rows=1 width=32) (never executed)
                            Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (restaurant_id = r.id))
                            Heap Fetches: 0
                            Index Searches: 0
Planning:
  Buffers: shared hit=14
Planning Time: 0.311 ms
Execution Time: 0.354 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND m.day = ANY(%(days)s)
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=646.17..646.31 rows=58 width=125) (actual time=0.659..0.663 rows=60.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 30kB
  Buffers: shared hit=247
  ->  Hash Right Join  (cost=306.62..644.47 rows=58 width=125) (actual time=0.088..0.645 rows=60.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=247
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.002..0.238 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=305.90..305.90 rows=58 width=113) (actual time=0.074..0.075 rows=60.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 15kB
              Buffers: shared hit=28
              ->  Subquery Scan on m  (cost=305.17..305.90 rows=58 width=113) (actual time=0.057..0.066 rows=60.00 loops=1)
                    Buffers: shared hit=28
                    ->  Sort  (cost=305.17..305.32 rows=58 width=129) (actual time=0.056..0.059 rows=60.00 loops=1)
                          Sort Key: m_1.day DESC, m_1.occurred_at DESC, m_1.id DESC
                          Sort Method: quicksort  Memory: 30kB
                          Buffers: shared hit=28
                          ->  Bitmap Heap Scan on meals m_1  (cost=89.11..303.47 rows=58 width=129) (actual time=0.023..0.038 rows=60.00 loops=1)
                                Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-30,2025-12-25,2025-12-22,2025-12-21,2025-12-16,2025-12-10,2025-12-09,2025-12-08,2025-12-07,2025-11-28,2025-11-26,2025-11-25,2025-11-23,2025-11-17,2025-11-15,2025-11-03,2025-10-29,2025-10-22,2025-10-18,2025-10-16}'::date[])))
                                Heap Blocks: exact=21
                                Buffers: shared hit=28
                                ->  Bitmap Index Scan on meals_user_day  (cost=0.00..89.05 rows=58 width=0) (actual time=0.017..0.017 rows=60.00 loops=1)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-30,2025-12-25,2025-12-22,2025-12-21,2025-12-16,2025-12-10,2025-12-09,2025-12-08,2025-12-07,2025-11-28,2025-11-26,2025-11-25,2025-11-23,2025-11-17,2025-11-15,2025-11-03,2025-10-29,2025-10-22,2025-10-18,2025-10-16}'::date[])))
                                      Index Searches: 2
                                      Buffers: shared hit=7
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.002..0.002 rows=1.00 loops=60)
                Buffers: shared hit=181
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.002 rows=2.00 loops=60)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 60
                      Buffers: shared hit=181
Planning:
  Buffers: shared hit=6
Planning Time: 0.173 ms
Execution Time: 0.691 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=289.43..289.43 rows=2 width=199) (actual time=0.553..0.561 rows=207.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 45kB
  Buffers: shared hit=765
  ->  Nested Loop  (cost=0.71..289.42 rows=2 width=199) (actual time=0.018..0.468 rows=207.00 loops=1)
        Buffers: shared hit=765
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..272.72 rows=2 width=56) (actual time=0.012..0.131 rows=207.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b7199-bf20-78a0-96d4-3ce7dcd56963,019b705a-3a40-77ab-bd3b-21cef85451fe,019b6f63-0900-7b03-b207-9d37bc2b2139,019b57d5-5f40-76ea-98b6-c6d07e844047,019b56b4-10c0-71a3-b402-4f58b4fa6520,019b558d-4400-70de-8614-7e0100b971da,019b4885-1580-7fd7-8ad7-a593c4ed39e8,019b4730-8200-7756-a1f3-467ff2ae14fb,019b4607-e080-7a09-97bf-ca225aa227b3,019b433b-ef40-788d-9788-09c5d4931827,019b4219-b660-7a99-b3fb-1c114513aaeb,019b4124-59e0-70a1-b3b9-660110c0e6e6,019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019b0aac-dea0-781f-945a-74837cf353b3,019b093b-e980-759e-9a95-0e0d50db9a6c,019b0852-73e0-7f67-b218-b20e543088b3,019b057a-9bc0-73c0-8999-ff07e8372ac4,019b0408-bc40-752f-973d-840a08efea64,019b034f-cc80-7f3a-b6b9-c29028544bea,019b008d-ed60-7e02-be5a-501354af74b1,019aff29-c980-7112-b9be-7c3f611fb9a3,019afe03-e720-7678-92d9-928f57859874,019afb2f-b880-7eeb-807c-1b1e968bfe70,019af9f2-0860-70af-8bfb-f9b5211dcaad,019af8db-b660-7092-8341-c54065fa7990,019accfc-f040-7d7c-9649-93dddda508b0,019acb93-4e20-7fd0-b511-1a5366d56683,019aca79-52a0-714c-88ea-ab9e5890cd0b,019ac2bb-34c0-71ef-a6b8-b6f56c03d505,019ac12b-1ee0-7e94-add2-6e9a70ca71a5,019ac017-8c00-7cdc-a7ec-1959518eed8f,019abd6d-7aa0-7102-a6c4-cd7ba0611f2b,019abc2b-36a0-7932-839d-c9725eafdb29,019abb40-d6a0-7939-b8cf-711f0464b413,019ab309-df40-792d-8416-500a206e7a13,019ab1cb-44c0-7a88-815b-2d4f4b77c5e5,019ab0b0-5ee0-71a2-a19b-5d1b6c1ef6a0,019a943e-4420-78eb-9564-f981266bde55,019a92fb-15c0-71ae-b3ab-43d5752dd3d7,019a91ca-36e0-770c-a813-a8bd7ae8d5d8,019a89f4-4b40-7bb7-86ab-ff7c3c771d3d,019a889f-b7c0-7fd0-87e7-2c39d2e30c8b,019a877e-6940-77f8-9779-89b2988fc576,019a4c4a-c580-730b-b9c7-a1e9859681bd,019a4ad1-9300-7b14-89d4-e52653ff5ea9,019a49b3-03a0-703f-af60-3d9d22a08e6c,019a320d-8c20-7ac1-a7fe-0935c585fd4d,019a30af-d0e0-74af-b573-bbd7425d158d,019a2fd3-2c80-7668-9503-7721eed1a827,019a0e07-70c0-7d99-bc22-b6afae0d6da6,019a0cad-5f00-7d53-b318-7996c0d45666,019a0bca-5200-7015-a926-e88f0eeef181,0199f968-8280-78e0-bc89-2f216eb24879,0199f80a-c740-7fd8-887d-2d51c7084202,0199f70a-6e40-7cf0-ba07-2764cea94fb2,0199ef66-dd40-70a0-9c3a-0467c2556233,0199edef-7f80-7df8-ac2f-402de241793e,0199ecd3-af40-7e7c-a096-f4687744ca55}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 39
              Buffers: shared hit=144
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=207)
              Index Cond: (id = e.food_id)
              Index Searches: 207
              Buffers: shared hit=621
Planning:
  Buffers: shared hit=6
Planning Time: 0.150 ms
Execution Time: 0.595 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=16.62..16.63 rows=1 width=68) (actual time=0.010..0.010 rows=1.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=6
  ->  Nested Loop  (cost=0.57..16.61 rows=1 width=68) (actual time=0.007..0.008 rows=1.00 loops=1)
        Buffers: shared hit=6
        ->  Index Scan using meal_restaurants_meal_id_restaurant_id_key on meal_restaurants mr  (cost=0.29..8.31 rows=1 width=48) (actual time=0.004..0.005 rows=1.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b280e-d7a0-7748-b93e-8e26fe0381f5}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 1
              Buffers: shared hit=3
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.002..0.002 rows=1.00 loops=1)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 1
              Buffers: shared hit=3
Planning:
  Buffers: shared hit=6
Planning Time: 0.102 ms
Execution Time: 0.021 ms
```

## Meal Days filtered by Restaurant

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.013..0.014 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.033 ms
Execution Time: 0.021 ms
```

```sql
        SELECT DISTINCT m.day FROM meals m
        WHERE m.user_id = %(user)s AND true AND 
(
    m.id IN (
        SELECT e.meal_id FROM food_entries e
        JOIN foods f ON f.id = e.food_id
        WHERE e.user_id = %(user)s AND f.user_id = %(user)s
          AND lower(f.name) LIKE lower(%(contains)s) ESCAPE '\'
    )
    OR m.id IN (
        SELECT mr.meal_id FROM meal_restaurants mr
        JOIN restaurants r ON r.id = mr.restaurant_id
        WHERE mr.user_id = %(user)s AND r.user_id = %(user)s
          AND lower(r.name) LIKE lower(%(contains)s) ESCAPE '\'
    )
)

        ORDER BY m.day DESC
        LIMIT %(limit)s

```

```
Limit  (cost=92.98..98.72 rows=21 width=4) (actual time=0.115..0.301 rows=21.00 loops=1)
  Buffers: shared hit=44
  ->  Unique  (cost=92.98..359.17 rows=974 width=4) (actual time=0.115..0.299 rows=21.00 loops=1)
        Buffers: shared hit=44
        ->  Index Only Scan Backward using meals_user_day on meals m  (cost=92.98..353.16 rows=2406 width=4) (actual time=0.114..0.294 rows=22.00 loops=1)
              Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Filter: ((ANY (id = (hashed SubPlan 1).col1)) OR (ANY (id = (hashed SubPlan 2).col1)))
              Rows Removed by Filter: 1390
              Heap Fetches: 0
              Index Searches: 1
              Buffers: shared hit=44
              SubPlan 1
                ->  Nested Loop  (cost=30.56..46.09 rows=49 width=16) (actual time=0.011..0.012 rows=0.00 loops=1)
                      Buffers: shared hit=7
                      ->  Bitmap Heap Scan on foods f  (cost=30.14..37.63 rows=1 width=16) (actual time=0.011..0.011 rows=0.00 loops=1)
                            Recheck Cond: (lower(name) ~~ '%diner%'::text)
                            Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                            Buffers: shared hit=7
                            ->  Bitmap Index Scan on foods_name_trgm  (cost=0.00..30.14 rows=2 width=0) (actual time=0.008..0.008 rows=0.00 loops=1)
                                  Index Cond: (lower(name) ~~ '%diner%'::text)
                                  Index Searches: 1
                                  Buffers: shared hit=7
                      ->  Index Only Scan using food_entries_user_food on food_entries e  (cost=0.42..8.45 rows=1 width=32) (never executed)
                            Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (food_id = f.id))
                            Heap Fetches: 0
                            Index Searches: 0
              SubPlan 2
                ->  Nested Loop  (cost=23.81..46.25 rows=38 width=16) (actual time=0.062..0.079 rows=48.00 loops=1)
                      Buffers: shared hit=21
                      ->  Bitmap Heap Scan on restaurants r  (cost=23.39..32.92 rows=3 width=16) (actual time=0.056..0.058 rows=3.00 loops=1)
                            Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (lower(name) ~~ '%diner%'::text))
                            Heap Blocks: exact=1
                            Buffers: shared hit=11
                            ->  BitmapAnd  (cost=23.39..23.39 rows=3 width=0) (actual time=0.050..0.050 rows=0.00 loops=1)
                                  Buffers: shared hit=10
                                  ->  Bitmap Index Scan on restaurants_user_name_key  (cost=0.00..4.50 rows=30 width=0) (actual time=0.004..0.004 rows=30.00 loops=1)
                                        Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                        Index Searches: 1
                                        Buffers: shared hit=3
                                  ->  Bitmap Index Scan on restaurants_name_trgm  (cost=0.00..18.64 rows=252 width=0) (actual time=0.045..0.045 rows=299.00 loops=1)
                                        Index Cond: (lower(name) ~~ '%diner%'::text)
                                        Index Searches: 1
                                        Buffers: shared hit=7
                      ->  Index Only Scan using meal_restaurants_user_restaurant on meal_restaurants mr  (cost=0.41..4.43 rows=1 width=32) (actual time=0.003..0.004 rows=16.00 loops=3)
                            Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (restaurant_id = r.id))
                            Heap Fetches: 0
                            Index Searches: 3
                            Buffers: shared hit=10
Planning:
  Buffers: shared hit=14
Planning Time: 0.355 ms
Execution Time: 0.335 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND m.day = ANY(%(days)s)
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=646.17..646.31 rows=58 width=125) (actual time=0.679..0.682 rows=60.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 31kB
  Buffers: shared hit=275
  ->  Hash Right Join  (cost=306.62..644.47 rows=58 width=125) (actual time=0.102..0.662 rows=60.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=275
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.003..0.244 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=305.90..305.90 rows=58 width=113) (actual time=0.089..0.090 rows=60.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 15kB
              Buffers: shared hit=56
              ->  Subquery Scan on m  (cost=305.17..305.90 rows=58 width=113) (actual time=0.068..0.079 rows=60.00 loops=1)
                    Buffers: shared hit=56
                    ->  Sort  (cost=305.17..305.32 rows=58 width=129) (actual time=0.067..0.070 rows=60.00 loops=1)
                          Sort Key: m_1.day DESC, m_1.occurred_at DESC, m_1.id DESC
                          Sort Method: quicksort  Memory: 31kB
                          Buffers: shared hit=56
                          ->  Bitmap Heap Scan on meals m_1  (cost=89.11..303.47 rows=58 width=129) (actual time=0.033..0.049 rows=60.00 loops=1)
                                Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-16,2025-11-04,2025-09-21,2025-09-02,2025-08-04,2025-08-01,2025-07-29,2025-07-04,2025-06-07,2025-05-08,2025-04-30,2025-04-27,2025-04-19,2025-03-06,2025-03-05,2025-02-04,2025-01-15,2024-12-18,2024-10-03,2024-09-29}'::date[])))
                                Heap Blocks: exact=20
                                Buffers: shared hit=56
                                ->  Bitmap Index Scan on meals_user_day  (cost=0.00..89.05 rows=58 width=0) (actual time=0.027..0.027 rows=60.00 loops=1)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-12-16,2025-11-04,2025-09-21,2025-09-02,2025-08-04,2025-08-01,2025-07-29,2025-07-04,2025-06-07,2025-05-08,2025-04-30,2025-04-27,2025-04-19,2025-03-06,2025-03-05,2025-02-04,2025-01-15,2024-12-18,2024-10-03,2024-09-29}'::date[])))
                                      Index Searches: 12
                                      Buffers: shared hit=36
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.002..0.002 rows=1.00 loops=60)
                Buffers: shared hit=181
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.002 rows=2.00 loops=60)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 60
                      Buffers: shared hit=181
Planning:
  Buffers: shared hit=6
Planning Time: 0.160 ms
Execution Time: 0.718 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=185.50..185.50 rows=1 width=199) (actual time=0.394..0.399 rows=137.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 38kB
  Buffers: shared hit=512
  ->  Nested Loop  (cost=0.71..185.49 rows=1 width=199) (actual time=0.016..0.356 rows=137.00 loops=1)
        Buffers: shared hit=512
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..177.14 rows=1 width=56) (actual time=0.010..0.084 rows=137.00 loops=1)
              Index Cond: (meal_id = ANY ('{019b29a2-9700-7df1-ae95-0bc96d21bc98,019b2739-8640-707a-a1bb-bbcaabf4d4a8,019a5138-5e40-77ab-ac30-99e3f06e6ffe,01996c0f-3500-74d3-b5e3-a13968ea54c3,01990b5f-0280-7273-9682-c9efd24fa915,01990a75-8ce0-71b3-9e97-eab4d128724f,0198760f-be40-709d-a4cf-2325df261370,01987503-7e60-754d-a216-7f84f937f65d,019867bb-39a0-7725-b2c0-6bd359dc9848,01986599-9220-75cf-931d-07561d2ed281,01985851-4d60-7ad8-893e-9986547bc5c9,0198572c-5560-73e3-87b5-7f61cb48f048,0197d7b6-f060-7d74-8c30-c1d597a0a7d2,0197d63e-a840-7c6c-943a-06b6e9273d4c,01974c8a-46e0-7334-a4bc-6e3b80942c16,01974a59-0f00-7a50-a44b-235d929cd969,0196b203-4180-7f14-af63-4c38c678e4bd,0196b095-0b80-721e-b91a-c778c1305832,019688e8-2f40-7dca-aefa-71509a8455f0,019686a1-e8c0-74c6-be32-749ca5a85d55,01967990-9280-7b40-9fb2-1a6212709a7b,0196773e-6520-752d-a271-f69b36fbcab2,01965040-6680-7310-90ea-614a4089ab29,01964ecf-7160-7aa4-a50f-f1812b6bf7af,01956c88-3260-7dc8-a098-5a5420f2527c,01956b93-c040-7e16-98bd-bf794134e4bb,019568cc-62e0-7138-9b85-aac02fb66c15,0195663f-9d80-71a1-bd1b-f40c0e9db409,0194d373-0c80-732b-aac7-a3fce267e6d5,0194d222-2280-7f03-8c66-9f897a275a13,01946c5e-cde0-7628-b8ca-da0711c10bc7,01946af9-bfa0-7ac2-a87e-d502bef5cc17,0193dc25-6ae0-7c0d-8a2b-6262e2551e15,0193d9eb-0b40-74de-a399-119d67035be9,0192534f-5100-7740-b527-e2813cfa6cee,0192523b-be20-7bb0-b5e2-1753704c62e5,01923fec-3e20-7a01-ab4d-8e42230ceb99,01923e87-2fe0-7845-9498-0ac4a4107d07}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 27
              Buffers: shared hit=101
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=137)
              Index Cond: (id = e.food_id)
              Index Searches: 137
              Buffers: shared hit=411
Planning:
  Buffers: shared hit=6
Planning Time: 0.166 ms
Execution Time: 0.431 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=126.46..126.47 rows=1 width=68) (actual time=0.186..0.187 rows=28.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=146
  ->  Nested Loop  (cost=114.41..126.45 rows=1 width=68) (actual time=0.062..0.178 rows=28.00 loops=1)
        Buffers: shared hit=146
        ->  Bitmap Heap Scan on meal_restaurants mr  (cost=114.13..118.15 rows=1 width=48) (actual time=0.058..0.070 rows=28.00 loops=1)
              Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (meal_id = ANY ('{019b280e-d7a0-7748-b93e-8e26fe0381f5,019a4fd3-5000-7c08-a38f-48ec5253fcd1,019a4ee3-71c0-74cf-a8ee-730c5016a408,01996e8d-5460-7725-9ec4-6ff19584b319,01996d36-01c0-7255-84c2-750574f743ef,01990c89-78c0-7b4d-952d-a98fece8118d,01987726-faa0-7f9a-8124-18005b8b6875,01986684-dc80-7c86-b108-df58e7da1f31,01985605-88a0-70c6-8131-831888fb0f98,0197d536-11e0-7819-9191-c03c7ffc1e86,01974b5a-5260-7f7e-8de2-609bdfe66ee7,0196afd2-f400-7337-826c-70d86b990f4e,0196875f-6c60-773c-acbb-28f397fcc049,01967822-5c80-7c29-be22-c05d331f3ea8,01964dc5-0640-727e-afd3-2be7ee5f3090,01956e0a-8ca0-7b0a-865c-fa7fd0efae0d,0195673c-4d00-7bb3-bf0b-8efa67ae77c7,0194d10d-a540-7074-8e59-0530189db536,01946a31-3f80-7a02-bafc-441da288c942,0193daae-f780-7d14-a95c-debf75caa6a2,019254ad-f6a0-7af5-96d3-1a73ff3dd57b,01923db1-de80-7022-86ef-345cde715aa0}'::uuid[])))
              Heap Blocks: exact=19
              Buffers: shared hit=62
              ->  BitmapAnd  (cost=114.08..114.08 rows=1 width=0) (actual time=0.053..0.053 rows=0.00 loops=1)
                    Buffers: shared hit=43
                    ->  Bitmap Index Scan on meal_restaurants_user_restaurant  (cost=0.00..19.28 rows=382 width=0) (actual time=0.023..0.023 rows=373.00 loops=1)
                          Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1
                          Buffers: shared hit=7
                    ->  Bitmap Index Scan on meal_restaurants_meal_id_restaurant_id_key  (cost=0.00..94.55 rows=27 width=0) (actual time=0.024..0.024 rows=28.00 loops=1)
                          Index Cond: (meal_id = ANY ('{019b280e-d7a0-7748-b93e-8e26fe0381f5,019a4fd3-5000-7c08-a38f-48ec5253fcd1,019a4ee3-71c0-74cf-a8ee-730c5016a408,01996e8d-5460-7725-9ec4-6ff19584b319,01996d36-01c0-7255-84c2-750574f743ef,01990c89-78c0-7b4d-952d-a98fece8118d,01987726-faa0-7f9a-8124-18005b8b6875,01986684-dc80-7c86-b108-df58e7da1f31,01985605-88a0-70c6-8131-831888fb0f98,0197d536-11e0-7819-9191-c03c7ffc1e86,01974b5a-5260-7f7e-8de2-609bdfe66ee7,0196afd2-f400-7337-826c-70d86b990f4e,0196875f-6c60-773c-acbb-28f397fcc049,01967822-5c80-7c29-be22-c05d331f3ea8,01964dc5-0640-727e-afd3-2be7ee5f3090,01956e0a-8ca0-7b0a-865c-fa7fd0efae0d,0195673c-4d00-7bb3-bf0b-8efa67ae77c7,0194d10d-a540-7074-8e59-0530189db536,01946a31-3f80-7a02-bafc-441da288c942,0193daae-f780-7d14-a95c-debf75caa6a2,019254ad-f6a0-7af5-96d3-1a73ff3dd57b,01923db1-de80-7022-86ef-345cde715aa0}'::uuid[]))
                          Index Searches: 18
                          Buffers: shared hit=36
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.003..0.003 rows=1.00 loops=28)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 28
              Buffers: shared hit=84
Planning:
  Buffers: shared hit=6
Planning Time: 0.122 ms
Execution Time: 0.203 ms
```

## Meal Days filtered by Category

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.009..0.009 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.037 ms
Execution Time: 0.015 ms
```

```sql
        SELECT DISTINCT m.day FROM meals m
        WHERE m.user_id = %(user)s AND true AND 
m.id IN (
    SELECT mr.meal_id FROM meal_restaurants mr
    JOIN restaurants r ON r.id = mr.restaurant_id
    WHERE mr.user_id = %(user)s AND r.user_id = %(user)s AND r.category = %(category)s
)

        ORDER BY m.day DESC
        LIMIT %(limit)s

```

```
Limit  (cost=309.54..309.55 rows=1 width=4) (actual time=0.314..0.318 rows=21.00 loops=1)
  Buffers: shared hit=43
  ->  Unique  (cost=309.54..309.55 rows=1 width=4) (actual time=0.313..0.317 rows=21.00 loops=1)
        Buffers: shared hit=43
        ->  Sort  (cost=309.54..309.55 rows=1 width=4) (actual time=0.313..0.314 rows=21.00 loops=1)
              Sort Key: m.day DESC
              Sort Method: quicksort  Memory: 25kB
              Buffers: shared hit=43
              ->  Hash Semi Join  (cost=56.97..309.53 rows=1 width=4) (actual time=0.047..0.311 rows=24.00 loops=1)
                    Hash Cond: (m.id = mr.meal_id)
                    Buffers: shared hit=43
                    ->  Index Only Scan Backward using meals_user_day on meals m  (cost=0.42..244.56 rows=3208 width=20) (actual time=0.004..0.180 rows=3285.00 loops=1)
                          Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Heap Fetches: 0
                          Index Searches: 1
                          Buffers: shared hit=32
                    ->  Hash  (cost=56.07..56.07 rows=38 width=16) (actual time=0.017..0.018 rows=24.00 loops=1)
                          Buckets: 1024  Batches: 1  Memory Usage: 10kB
                          Buffers: shared hit=11
                          ->  Nested Loop  (cost=4.92..56.07 rows=38 width=16) (actual time=0.011..0.016 rows=24.00 loops=1)
                                Buffers: shared hit=11
                                ->  Bitmap Heap Scan on restaurants r  (cost=4.51..42.74 rows=3 width=16) (actual time=0.007..0.008 rows=2.00 loops=1)
                                      Recheck Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                      Filter: (category = 'boba'::text)
                                      Rows Removed by Filter: 28
                                      Heap Blocks: exact=1
                                      Buffers: shared hit=4
                                      ->  Bitmap Index Scan on restaurants_user_name_key  (cost=0.00..4.50 rows=30 width=0) (actual time=0.003..0.003 rows=30.00 loops=1)
                                            Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                            Index Searches: 1
                                            Buffers: shared hit=3
                                ->  Index Only Scan using meal_restaurants_user_restaurant on meal_restaurants mr  (cost=0.41..4.43 rows=1 width=32) (actual time=0.002..0.003 rows=12.00 loops=2)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (restaurant_id = r.id))
                                      Heap Fetches: 0
                                      Index Searches: 2
                                      Buffers: shared hit=7
Planning:
  Buffers: shared hit=20
Planning Time: 0.166 ms
Execution Time: 0.333 ms
```

```sql
SELECT m.id, m.kind, m.label, m.occurred_at, m.occurred_tz, m.day,
       (
           SELECT count(*) FROM meals n
           WHERE n.user_id = m.user_id AND n.day = m.day
             AND (n.occurred_at, n.id) <= (m.occurred_at, m.id)
       ) AS number,
       r.id AS restaurant_id, r.name AS restaurant_name,
       r.archived_at IS NOT NULL AS restaurant_archived,
       r.category AS restaurant_category
FROM (
    SELECT * FROM meals m
    WHERE m.user_id = %(user)s AND m.day = ANY(%(days)s)
    ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC
    LIMIT %(limit)s
) m
-- Only for the fallback below. Goes with the column, in the contract step.
LEFT JOIN restaurants r ON r.id = m.restaurant_id
ORDER BY m.day DESC, m.occurred_at DESC, m.id DESC

```

```
Sort  (cost=646.17..646.31 rows=58 width=125) (actual time=0.481..0.484 rows=60.00 loops=1)
  Sort Key: m.day DESC, m.occurred_at DESC, m.id DESC
  Sort Method: quicksort  Memory: 31kB
  Buffers: shared hit=271
  ->  Hash Right Join  (cost=306.62..644.47 rows=58 width=125) (actual time=0.073..0.469 rows=60.00 loops=1)
        Hash Cond: (r.id = m.restaurant_id)
        Buffers: shared hit=271
        ->  Seq Scan on restaurants r  (cost=0.00..68.00 rows=3000 width=43) (actual time=0.002..0.188 rows=3000.00 loops=1)
              Buffers: shared hit=38
        ->  Hash  (cost=305.90..305.90 rows=58 width=113) (actual time=0.063..0.064 rows=60.00 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 15kB
              Buffers: shared hit=52
              ->  Subquery Scan on m  (cost=305.17..305.90 rows=58 width=113) (actual time=0.050..0.056 rows=60.00 loops=1)
                    Buffers: shared hit=52
                    ->  Sort  (cost=305.17..305.32 rows=58 width=129) (actual time=0.050..0.052 rows=60.00 loops=1)
                          Sort Key: m_1.day DESC, m_1.occurred_at DESC, m_1.id DESC
                          Sort Method: quicksort  Memory: 31kB
                          Buffers: shared hit=52
                          ->  Bitmap Heap Scan on meals m_1  (cost=89.11..303.47 rows=58 width=129) (actual time=0.023..0.037 rows=60.00 loops=1)
                                Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-09-27,2025-09-23,2025-08-28,2025-07-03,2025-04-15,2025-03-22,2025-03-20,2025-02-27,2025-02-15,2025-02-03,2025-01-27,2025-01-11,2024-12-21,2024-12-08,2024-05-09,2024-05-08,2024-03-23,2024-02-06,2023-09-26,2023-07-06}'::date[])))
                                Heap Blocks: exact=23
                                Buffers: shared hit=52
                                ->  Bitmap Index Scan on meals_user_day  (cost=0.00..89.05 rows=58 width=0) (actual time=0.019..0.019 rows=60.00 loops=1)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day = ANY ('{2025-09-27,2025-09-23,2025-08-28,2025-07-03,2025-04-15,2025-03-22,2025-03-20,2025-02-27,2025-02-15,2025-02-03,2025-01-27,2025-01-11,2024-12-21,2024-12-08,2024-05-09,2024-05-08,2024-03-23,2024-02-06,2023-09-26,2023-07-06}'::date[])))
                                      Index Searches: 8
                                      Buffers: shared hit=29
        SubPlan 1
          ->  Aggregate  (cost=4.45..4.46 rows=1 width=8) (actual time=0.001..0.001 rows=1.00 loops=60)
                Buffers: shared hit=181
                ->  Index Only Scan using meals_user_day on meals n  (cost=0.42..4.45 rows=1 width=0) (actual time=0.001..0.001 rows=2.00 loops=60)
                      Index Cond: ((user_id = m.user_id) AND (day = m.day) AND (ROW(occurred_at, id) <= ROW(m.occurred_at, m.id)))
                      Heap Fetches: 0
                      Index Searches: 60
                      Buffers: shared hit=181
Planning:
  Buffers: shared hit=6
Planning Time: 0.112 ms
Execution Time: 0.503 ms
```

```sql
SELECT e.meal_id, e.quantity, e.unit, f.id, f.name,
       f.archived_at IS NOT NULL AS archived,
       CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal AS kcal, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g AS protein_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g AS carbs_g, CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g AS fat_g, (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)) AS uncounted
FROM food_entries e
JOIN foods f ON f.id = e.food_id
WHERE e.user_id = %(user)s AND e.meal_id = ANY(%(meal_ids)s)
ORDER BY e.id

```

```
Sort  (cost=180.99..181.00 rows=1 width=199) (actual time=0.222..0.225 rows=133.00 loops=1)
  Sort Key: e.id
  Sort Method: quicksort  Memory: 37kB
  Buffers: shared hit=511
  ->  Nested Loop  (cost=0.71..180.98 rows=1 width=199) (actual time=0.011..0.201 rows=133.00 loops=1)
        Buffers: shared hit=511
        ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..172.64 rows=1 width=56) (actual time=0.007..0.071 rows=133.00 loops=1)
              Index Cond: (meal_id = ANY ('{01998d73-7c60-7e39-916d-8652cd95500e,01998afc-b000-7c7f-9cd7-740634d3f53f,019978f4-9940-7041-a287-0b8010fe14e5,0199778e-a0a0-7219-9e85-04edc795c76a,0198f2e0-9020-7fe1-8c10-692656753c50,0198f171-6fc0-72e4-afb7-31d9690066d7,0197d26e-b480-7a40-8ddd-08f46d3e9583,0197d11e-b4e0-74c6-9219-7437da295128,01963ba6-0c20-7b98-8821-96c21955088e,01963955-b380-7ee4-b273-3307a3b61668,0195bec2-eac0-7931-975e-a0adc29ea4d4,0195bda3-7100-717d-a627-d40389b31535,0195b5b9-6120-7155-b208-8bf022b4a91f,0195b48b-4160-764a-94a0-e3aaeaa61384,019549cc-9860-7515-b593-7a8a5f995870,0195485e-6260-7d68-894d-ebae6b4aa7c6,01950c25-d1c0-7b9b-8289-4934e4a773dc,0195098c-3b20-7346-bdf3-6333289a2ef0,0194ce45-5d80-7c6f-8cac-060b26f77271,0194cc05-7fa0-7a9d-8a69-3f465daf181c,0194a8f3-d660-7655-a351-00d66625190c,019457a7-2780-720d-a75e-9f9f28ca5069,0193ebbf-dd00-7934-854d-4fe2ef6c5b41,0193e967-4700-77b8-8c36-095e6fb6638c,0193a8cb-5c40-77f5-b934-7013da536e04,0193a778-9d80-7890-be06-95d055063253,018f5fa3-7920-7afb-a529-897e8afe9d64,018f5e49-6760-7549-8879-e91b3e3f9bc7,018f5a93-1620-7e8a-aea4-ad59281e6e92,018f580c-b960-7e24-af80-0e375c669093,018e6d77-9fa0-725b-9904-6e4d8651ceae,018e6b14-f780-7320-ab29-0df6cecebd09,018d80df-ff20-79b0-94bb-8504a7ba7f8b,018d7f73-9de0-7e9d-b997-2024b77fdb29,018ad3d5-d180-7744-9bc1-86415c86e2ac,018ad26d-19c0-758e-8a61-974436deabb2,01892c25-7680-79c9-ac3f-f7709d0ae02e}'::uuid[]))
              Filter: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Index Searches: 30
              Buffers: shared hit=112
        ->  Index Scan using foods_id_user_id_key on foods f  (cost=0.29..8.30 rows=1 width=229) (actual time=0.001..0.001 rows=1.00 loops=133)
              Index Cond: (id = e.food_id)
              Index Searches: 133
              Buffers: shared hit=399
Planning:
  Buffers: shared hit=6
Planning Time: 0.119 ms
Execution Time: 0.243 ms
```

```sql
SELECT mr.meal_id, r.id, r.name, r.archived_at IS NOT NULL AS archived, r.category
FROM meal_restaurants mr
JOIN restaurants r ON r.id = mr.restaurant_id
WHERE mr.user_id = %(user)s AND mr.meal_id = ANY(%(meal_ids)s)
ORDER BY mr.id

```

```
Sort  (cost=126.76..126.77 rows=1 width=68) (actual time=0.115..0.117 rows=32.00 loops=1)
  Sort Key: mr.id
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=161
  ->  Nested Loop  (cost=114.71..126.75 rows=1 width=68) (actual time=0.059..0.107 rows=32.00 loops=1)
        Buffers: shared hit=161
        ->  Bitmap Heap Scan on meal_restaurants mr  (cost=114.43..118.45 rows=1 width=48) (actual time=0.055..0.065 rows=32.00 loops=1)
              Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (meal_id = ANY ('{01998bdf-bd00-767b-865f-3bddc201af32,01997686-f4a0-7eb6-a5b7-b7c027454dcf,0198f08e-62c0-707d-bb77-b13e7781e1fa,0197d01b-9cc0-770f-a66b-734c16903b94,01963a62-ddc0-71c2-b0ee-a8dfb0582b3f,0195c02b-a280-7c9b-bfd4-373c40ce3cab,0195b355-cea0-7696-98e4-5a53ec3d113a,01954763-87a0-73ad-8f1d-22fa646d245f,01950a8f-5340-719a-967b-9dca52670b83,0194ccbe-6f60-72c3-bae3-0e834a8b9239,0194aa2b-1de0-7ebf-bcdb-4ed3a9a58936,0194a7e1-2de0-73c5-9a5a-6558bf23fc56,01945687-adc0-79e9-aa44-edf54cfa6d27,01945559-8e00-7180-a71a-3c7f9fbd51db,0193ea1d-77a0-70bd-ac55-3cd01591ab99,0193a657-4f00-73dc-a9df-c86629000f86,018f5d55-dfa0-7d09-bd4f-730be88d8be0,018f590b-3da0-7b2e-a932-78a42dc638a2,018e6c43-1740-7c31-8b6f-ebcd55d59387,018d7e92-65a0-734b-a356-280bdb2a23c4,018ad154-08a0-744b-9783-e630ae8de112,01892d7e-9de0-7601-9e9b-52898a9dc74f,01892b04-2800-7aec-9127-f4552a1ba1d1}'::uuid[])))
              Heap Blocks: exact=20
              Buffers: shared hit=65
              ->  BitmapAnd  (cost=114.37..114.37 rows=1 width=0) (actual time=0.050..0.050 rows=0.00 loops=1)
                    Buffers: shared hit=45
                    ->  Bitmap Index Scan on meal_restaurants_user_restaurant  (cost=0.00..19.28 rows=382 width=0) (actual time=0.021..0.021 rows=373.00 loops=1)
                          Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1
                          Buffers: shared hit=7
                    ->  Bitmap Index Scan on meal_restaurants_meal_id_restaurant_id_key  (cost=0.00..94.84 rows=29 width=0) (actual time=0.023..0.023 rows=32.00 loops=1)
                          Index Cond: (meal_id = ANY ('{01998bdf-bd00-767b-865f-3bddc201af32,01997686-f4a0-7eb6-a5b7-b7c027454dcf,0198f08e-62c0-707d-bb77-b13e7781e1fa,0197d01b-9cc0-770f-a66b-734c16903b94,01963a62-ddc0-71c2-b0ee-a8dfb0582b3f,0195c02b-a280-7c9b-bfd4-373c40ce3cab,0195b355-cea0-7696-98e4-5a53ec3d113a,01954763-87a0-73ad-8f1d-22fa646d245f,01950a8f-5340-719a-967b-9dca52670b83,0194ccbe-6f60-72c3-bae3-0e834a8b9239,0194aa2b-1de0-7ebf-bcdb-4ed3a9a58936,0194a7e1-2de0-73c5-9a5a-6558bf23fc56,01945687-adc0-79e9-aa44-edf54cfa6d27,01945559-8e00-7180-a71a-3c7f9fbd51db,0193ea1d-77a0-70bd-ac55-3cd01591ab99,0193a657-4f00-73dc-a9df-c86629000f86,018f5d55-dfa0-7d09-bd4f-730be88d8be0,018f590b-3da0-7b2e-a932-78a42dc638a2,018e6c43-1740-7c31-8b6f-ebcd55d59387,018d7e92-65a0-734b-a356-280bdb2a23c4,018ad154-08a0-744b-9783-e630ae8de112,01892d7e-9de0-7601-9e9b-52898a9dc74f,01892b04-2800-7aec-9127-f4552a1ba1d1}'::uuid[]))
                          Index Searches: 19
                          Buffers: shared hit=38
        ->  Index Scan using restaurants_id_user_id_key on restaurants r  (cost=0.28..8.30 rows=1 width=43) (actual time=0.001..0.001 rows=1.00 loops=32)
              Index Cond: (id = mr.restaurant_id)
              Index Searches: 32
              Buffers: shared hit=96
Planning:
  Buffers: shared hit=6
Planning Time: 0.117 ms
Execution Time: 0.132 ms
```

## Day totals for a year

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.014..0.015 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.034 ms
Execution Time: 0.021 ms
```

```sql
SELECT d.day, d.restaurant_day,
       CASE WHEN d.restaurant_day THEN u.restaurant_day_kcal ELSE d.kcal END AS kcal,
       CASE WHEN NOT d.restaurant_day THEN d.protein_g END AS protein_g,
       CASE WHEN NOT d.restaurant_day THEN d.carbs_g END AS carbs_g,
       CASE WHEN NOT d.restaurant_day THEN d.fat_g END AS fat_g,
       NOT d.restaurant_day AND d.uncounted > 0 AS incomplete
FROM (
    SELECT m.day,
           bool_or(m.kind = 'restaurant') AS restaurant_day,
           coalesce(sum(CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.kcal), 0) AS kcal,
           coalesce(sum(CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.protein_g), 0) AS protein_g,
           coalesce(sum(CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.carbs_g), 0) AS carbs_g,
           coalesce(sum(CASE e.unit WHEN 'g' THEN e.quantity ELSE e.quantity * f.piece_g END / f.basis_g * f.fat_g), 0) AS fat_g,
           count(*) FILTER (WHERE e.id IS NOT NULL AND (f.basis_g IS NULL OR (e.unit = 'count' AND f.piece_g IS NULL)))
               AS uncounted
    FROM meals m
    LEFT JOIN food_entries e ON e.meal_id = m.id
    LEFT JOIN foods f ON f.id = e.food_id
    WHERE m.user_id = %(user)s AND m.day >= %(from_day)s AND m.day <= %(to_day)s
    GROUP BY m.day
) d
JOIN users u ON u.id = %(user)s
ORDER BY d.day DESC

```

```
Sort  (cost=11923.64..11925.35 rows=684 width=134) (actual time=12.581..12.596 rows=367.00 loops=1)
  Sort Key: m.day DESC
  Sort Method: quicksort  Memory: 38kB
  Buffers: shared hit=4960
  ->  Nested Loop  (cost=11866.95..11891.43 rows=684 width=134) (actual time=12.357..12.483 rows=367.00 loops=1)
        Buffers: shared hit=4960
        ->  Seq Scan on users u  (cost=0.00..2.25 rows=1 width=5) (actual time=0.009..0.010 rows=1.00 loops=1)
              Filter: (id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Rows Removed by Filter: 99
              Buffers: shared hit=1
        ->  HashAggregate  (cost=11866.95..11880.63 rows=684 width=141) (actual time=12.346..12.417 rows=367.00 loops=1)
              Group Key: m.day
              Batches: 1  Memory Usage: 609kB
              Buffers: shared hit=4959
              ->  Hash Left Join  (cost=776.49..11656.07 rows=3374 width=226) (actual time=5.690..10.390 rows=3491.00 loops=1)
                    Hash Cond: (e.food_id = f.id)
                    Buffers: shared hit=4959
                    ->  Nested Loop Left Join  (cost=78.49..10949.22 rows=3374 width=50) (actual time=0.110..4.102 rows=3491.00 loops=1)
                          Buffers: shared hit=4711
                          ->  Bitmap Heap Scan on meals m  (cost=78.06..2696.74 rows=1070 width=26) (actual time=0.096..0.558 rows=1101.00 loops=1)
                                Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day >= '2024-12-29'::date) AND (day <= '2025-12-30'::date))
                                Heap Blocks: exact=379
                                Buffers: shared hit=391
                                ->  Bitmap Index Scan on meals_user_day  (cost=0.00..77.80 rows=1070 width=0) (actual time=0.068..0.068 rows=1101.00 loops=1)
                                      Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (day >= '2024-12-29'::date) AND (day <= '2025-12-30'::date))
                                      Index Searches: 1
                                      Buffers: shared hit=12
                          ->  Index Scan using food_entries_meal on food_entries e  (cost=0.42..7.67 rows=4 width=56) (actual time=0.002..0.002 rows=3.06 loops=1101)
                                Index Cond: (meal_id = m.id)
                                Index Searches: 1101
                                Buffers: shared hit=4320
                    ->  Hash  (cost=448.00..448.00 rows=20000 width=208) (actual time=5.486..5.486 rows=20000.00 loops=1)
                          Buckets: 32768  Batches: 1  Memory Usage: 1194kB
                          Buffers: shared hit=248
                          ->  Seq Scan on foods f  (cost=0.00..448.00 rows=20000 width=208) (actual time=0.004..1.922 rows=20000.00 loops=1)
                                Buffers: shared hit=248
Planning:
  Buffers: shared hit=28
Planning Time: 0.513 ms
Execution Time: 12.652 ms
```

## Recent Foods

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.009..0.009 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.025 ms
Execution Time: 0.014 ms
```

```sql
    SELECT c.id, c.name, c.archived_at IS NOT NULL AS archived, u.day AS last_used_day,
        u.*, c.basis_g, c.kcal, c.protein_g, c.carbs_g, c.fat_g, c.piece_g
    FROM foods c
    LEFT JOIN LATERAL (
    SELECT m.day, m.occurred_at, e.unit AS last_unit, e.quantity AS last_quantity
    FROM food_entries e JOIN meals m ON m.id = e.meal_id
    WHERE e.user_id = c.user_id AND e.food_id = c.id
    ORDER BY m.day DESC, m.occurred_at DESC, e.id DESC
    LIMIT 1
) u ON true
    WHERE c.user_id = %(user)s AND c.archived_at IS NULL
    ORDER BY u.day DESC NULLS LAST, u.occurred_at DESC NULLS LAST, lower(c.name), c.id
    LIMIT %(limit)s

```

```
Limit  (cost=3481.96..3481.99 rows=10 width=278) (actual time=27.244..27.247 rows=10.00 loops=1)
  Buffers: shared hit=48320
  ->  Sort  (cost=3481.96..3482.44 rows=190 width=278) (actual time=27.244..27.245 rows=10.00 loops=1)
        Sort Key: m.day DESC NULLS LAST, m.occurred_at DESC NULLS LAST, (lower(c.name)), c.id
        Sort Method: top-N heapsort  Memory: 26kB
        Buffers: shared hit=48320
        ->  Nested Loop Left Join  (cost=30.73..3477.86 rows=190 width=278) (actual time=4.036..27.167 rows=188.00 loops=1)
              Buffers: shared hit=48320
              ->  Bitmap Heap Scan on foods c  (cost=13.83..262.57 rows=190 width=245) (actual time=0.020..0.074 rows=188.00 loops=1)
                    Recheck Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                    Filter: (archived_at IS NULL)
                    Rows Removed by Filter: 12
                    Heap Blocks: exact=3
                    Buffers: shared hit=7
                    ->  Bitmap Index Scan on foods_user_name_key  (cost=0.00..13.79 rows=200 width=0) (actual time=0.013..0.013 rows=200.00 loops=1)
                          Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1
                          Buffers: shared hit=4
              ->  Limit  (cost=16.90..16.90 rows=1 width=36) (actual time=0.143..0.143 rows=1.00 loops=188)
                    Buffers: shared hit=48313
                    ->  Sort  (cost=16.90..16.90 rows=1 width=36) (actual time=0.142..0.142 rows=1.00 loops=188)
                          Sort Key: m.day DESC, m.occurred_at DESC, e.id DESC
                          Sort Method: top-N heapsort  Memory: 25kB
                          Buffers: shared hit=48313
                          ->  Nested Loop  (cost=0.85..16.89 rows=1 width=36) (actual time=0.006..0.131 rows=52.35 loops=188)
                                Buffers: shared hit=48313
                                ->  Index Scan using food_entries_user_food on food_entries e  (cost=0.42..8.45 rows=1 width=40) (actual time=0.004..0.023 rows=52.35 loops=188)
                                      Index Cond: ((user_id = c.user_id) AND (food_id = c.id))
                                      Index Searches: 188
                                      Buffers: shared hit=8949
                                ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=28) (actual time=0.002..0.002 rows=1.00 loops=9841)
                                      Index Cond: (id = e.meal_id)
                                      Index Searches: 9841
                                      Buffers: shared hit=39364
Planning:
  Buffers: shared hit=16
Planning Time: 0.270 ms
Execution Time: 27.277 ms
```

## Recent Restaurants

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.011 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.026 ms
Execution Time: 0.016 ms
```

```sql
    SELECT c.id, c.name, c.archived_at IS NOT NULL AS archived, u.day AS last_used_day,
        u.*, c.category
    FROM restaurants c
    LEFT JOIN LATERAL (
    SELECT m.day, m.occurred_at
    FROM meal_restaurants mr JOIN meals m ON m.id = mr.meal_id
    WHERE mr.user_id = c.user_id AND mr.restaurant_id = c.id
    ORDER BY m.day DESC, m.occurred_at DESC
    LIMIT 1
) u ON true
    WHERE c.user_id = %(user)s AND c.archived_at IS NULL
    ORDER BY u.day DESC NULLS LAST, u.occurred_at DESC NULLS LAST, lower(c.name), c.id
    LIMIT %(limit)s

```

```
Limit  (cost=404.54..404.57 rows=10 width=84) (actual time=1.052..1.054 rows=10.00 loops=1)
  Buffers: shared hit=1540
  ->  Sort  (cost=404.54..404.61 rows=28 width=84) (actual time=1.052..1.053 rows=10.00 loops=1)
        Sort Key: m.day DESC NULLS LAST, m.occurred_at DESC NULLS LAST, (lower(c.name)), c.id
        Sort Method: top-N heapsort  Memory: 27kB
        Buffers: shared hit=1540
        ->  Nested Loop Left Join  (cost=17.40..403.94 rows=28 width=84) (actual time=0.065..1.028 rows=29.00 loops=1)
              Buffers: shared hit=1540
              ->  Bitmap Heap Scan on restaurants c  (cost=4.51..42.67 rows=28 width=59) (actual time=0.010..0.020 rows=29.00 loops=1)
                    Recheck Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                    Filter: (archived_at IS NULL)
                    Rows Removed by Filter: 1
                    Heap Blocks: exact=1
                    Buffers: shared hit=4
                    ->  Bitmap Index Scan on restaurants_user_name_key  (cost=0.00..4.50 rows=30 width=0) (actual time=0.005..0.005 rows=30.00 loops=1)
                          Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1
                          Buffers: shared hit=3
              ->  Limit  (cost=12.89..12.89 rows=1 width=12) (actual time=0.033..0.033 rows=1.00 loops=29)
                    Buffers: shared hit=1536
                    ->  Sort  (cost=12.89..12.89 rows=1 width=12) (actual time=0.033..0.033 rows=1.00 loops=29)
                          Sort Key: m.day DESC, m.occurred_at DESC
                          Sort Method: top-N heapsort  Memory: 25kB
                          Buffers: shared hit=1536
                          ->  Nested Loop  (cost=0.84..12.88 rows=1 width=12) (actual time=0.006..0.030 rows=12.48 loops=29)
                                Buffers: shared hit=1536
                                ->  Index Only Scan using meal_restaurants_user_restaurant on meal_restaurants mr  (cost=0.41..4.43 rows=1 width=16) (actual time=0.003..0.004 rows=12.48 loops=29)
                                      Index Cond: ((user_id = c.user_id) AND (restaurant_id = c.id))
                                      Heap Fetches: 0
                                      Index Searches: 29
                                      Buffers: shared hit=88
                                ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=28) (actual time=0.002..0.002 rows=1.00 loops=362)
                                      Index Cond: (id = mr.meal_id)
                                      Index Searches: 362
                                      Buffers: shared hit=1448
Planning:
  Buffers: shared hit=14
Planning Time: 0.223 ms
Execution Time: 1.075 ms
```

## Foods typeahead, short

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.010 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.029 ms
Execution Time: 0.016 ms
```

```sql
    SELECT c.id, c.name, c.archived_at IS NOT NULL AS archived, u.day AS last_used_day,
        u.*, c.basis_g, c.kcal, c.protein_g, c.carbs_g, c.fat_g, c.piece_g
    FROM foods c
    LEFT JOIN LATERAL (
    SELECT m.day, m.occurred_at, e.unit AS last_unit, e.quantity AS last_quantity
    FROM food_entries e JOIN meals m ON m.id = e.meal_id
    WHERE e.user_id = c.user_id AND e.food_id = c.id
    ORDER BY m.day DESC, m.occurred_at DESC, e.id DESC
    LIMIT 1
) u ON true
    WHERE c.user_id = %(user)s AND c.archived_at IS NULL AND lower(c.name) LIKE lower(%(prefix)s) ESCAPE '\'
    ORDER BY lower(c.name) LIKE lower(%(prefix)s) ESCAPE '\' DESC, word_similarity(lower(%(q)s), lower(c.name)) DESC, lower(c.name), c.id
    LIMIT %(limit)s

```

```
Limit  (cost=223.71..223.74 rows=9 width=283) (actual time=0.630..0.632 rows=9.00 loops=1)
  Buffers: shared hit=892
  ->  Sort  (cost=223.71..223.74 rows=9 width=283) (actual time=0.629..0.631 rows=9.00 loops=1)
        Sort Key: ((lower(c.name) ~~ 'gr%'::text)) DESC, (word_similarity('gr'::text, lower(c.name))) DESC, (lower(c.name)), c.id
        Sort Method: quicksort  Memory: 26kB
        Buffers: shared hit=892
        ->  Nested Loop Left Join  (cost=57.06..223.57 rows=9 width=283) (actual time=0.299..0.614 rows=9.00 loops=1)
              Buffers: shared hit=892
              ->  Bitmap Heap Scan on foods c  (cost=40.17..71.18 rows=9 width=245) (actual time=0.119..0.126 rows=9.00 loops=1)
                    Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (lower(name) ~~ 'gr%'::text))
                    Filter: (archived_at IS NULL)
                    Heap Blocks: exact=3
                    Buffers: shared hit=12
                    ->  BitmapAnd  (cost=40.17..40.17 rows=9 width=0) (actual time=0.112..0.113 rows=0.00 loops=1)
                          Buffers: shared hit=9
                          ->  Bitmap Index Scan on foods_user_name_key  (cost=0.00..13.79 rows=200 width=0) (actual time=0.010..0.010 rows=200.00 loops=1)
                                Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                Index Searches: 1
                                Buffers: shared hit=4
                          ->  Bitmap Index Scan on foods_name_trgm  (cost=0.00..26.12 rows=933 width=0) (actual time=0.101..0.101 rows=1027.00 loops=1)
                                Index Cond: (lower(name) ~~ 'gr%'::text)
                                Index Searches: 1
                                Buffers: shared hit=5
              ->  Limit  (cost=16.90..16.90 rows=1 width=36) (actual time=0.050..0.050 rows=1.00 loops=9)
                    Buffers: shared hit=880
                    ->  Sort  (cost=16.90..16.90 rows=1 width=36) (actual time=0.050..0.050 rows=1.00 loops=9)
                          Sort Key: m.day DESC, m.occurred_at DESC, e.id DESC
                          Sort Method: top-N heapsort  Memory: 25kB
                          Buffers: shared hit=880
                          ->  Nested Loop  (cost=0.85..16.89 rows=1 width=36) (actual time=0.005..0.046 rows=19.00 loops=9)
                                Buffers: shared hit=880
                                ->  Index Scan using food_entries_user_food on food_entries e  (cost=0.42..8.45 rows=1 width=40) (actual time=0.003..0.009 rows=19.00 loops=9)
                                      Index Cond: ((user_id = c.user_id) AND (food_id = c.id))
                                      Index Searches: 9
                                      Buffers: shared hit=196
                                ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=28) (actual time=0.002..0.002 rows=1.00 loops=171)
                                      Index Cond: (id = e.meal_id)
                                      Index Searches: 171
                                      Buffers: shared hit=684
Planning:
  Buffers: shared hit=17
Planning Time: 0.224 ms
Execution Time: 0.682 ms
```

## Foods typeahead, typo

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.011 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.029 ms
Execution Time: 0.017 ms
```

```sql
    SELECT c.id, c.name, c.archived_at IS NOT NULL AS archived, u.day AS last_used_day,
        u.*, c.basis_g, c.kcal, c.protein_g, c.carbs_g, c.fat_g, c.piece_g
    FROM foods c
    LEFT JOIN LATERAL (
    SELECT m.day, m.occurred_at, e.unit AS last_unit, e.quantity AS last_quantity
    FROM food_entries e JOIN meals m ON m.id = e.meal_id
    WHERE e.user_id = c.user_id AND e.food_id = c.id
    ORDER BY m.day DESC, m.occurred_at DESC, e.id DESC
    LIMIT 1
) u ON true
    WHERE c.user_id = %(user)s AND c.archived_at IS NULL AND (lower(c.name) LIKE lower(%(prefix)s) ESCAPE '\' OR lower(%(q)s) <%% lower(c.name))
    ORDER BY lower(c.name) LIKE lower(%(prefix)s) ESCAPE '\' DESC, word_similarity(lower(%(q)s), lower(c.name)) DESC, lower(c.name), c.id
    LIMIT %(limit)s

```

```
Limit  (cost=285.28..285.30 rows=7 width=283) (actual time=1.101..1.103 rows=8.00 loops=1)
  Buffers: shared hit=1228
  ->  Sort  (cost=285.28..285.30 rows=7 width=283) (actual time=1.100..1.102 rows=8.00 loops=1)
        Sort Key: ((lower(c.name) ~~ 'chiken%'::text)) DESC, (word_similarity('chiken'::text, lower(c.name))) DESC, (lower(c.name)), c.id
        Sort Method: quicksort  Memory: 26kB
        Buffers: shared hit=1228
        ->  Nested Loop Left Join  (cost=155.68..285.18 rows=7 width=283) (actual time=0.593..1.089 rows=8.00 loops=1)
              Buffers: shared hit=1228
              ->  Bitmap Heap Scan on foods c  (cost=138.79..166.66 rows=7 width=245) (actual time=0.309..0.350 rows=8.00 loops=1)
                    Recheck Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND ((lower(name) ~~ 'chiken%'::text) OR ('chiken'::text <% lower(name))))
                    Filter: ((archived_at IS NULL) AND ((lower(name) ~~ 'chiken%'::text) OR ('chiken'::text <% lower(name))))
                    Rows Removed by Filter: 1
                    Heap Blocks: exact=2
                    Buffers: shared hit=36
                    ->  BitmapAnd  (cost=138.79..138.79 rows=8 width=0) (actual time=0.293..0.293 rows=0.00 loops=1)
                          Buffers: shared hit=34
                          ->  Bitmap Index Scan on foods_user_name_key  (cost=0.00..13.79 rows=200 width=0) (actual time=0.010..0.010 rows=200.00 loops=1)
                                Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                                Index Searches: 1
                                Buffers: shared hit=4
                          ->  BitmapOr  (cost=124.75..124.75 rows=763 width=0) (actual time=0.281..0.282 rows=0.00 loops=1)
                                Buffers: shared hit=30
                                ->  Bitmap Index Scan on foods_name_trgm  (cost=0.00..56.14 rows=2 width=0) (actual time=0.028..0.028 rows=0.00 loops=1)
                                      Index Cond: (lower(name) ~~ 'chiken%'::text)
                                      Index Searches: 1
                                      Buffers: shared hit=14
                                ->  Bitmap Index Scan on foods_name_trgm  (cost=0.00..68.61 rows=762 width=0) (actual time=0.253..0.253 rows=662.00 loops=1)
                                      Index Cond: (lower(name) %> 'chiken'::text)
                                      Index Searches: 1
                                      Buffers: shared hit=16
              ->  Limit  (cost=16.90..16.90 rows=1 width=36) (actual time=0.088..0.088 rows=1.00 loops=8)
                    Buffers: shared hit=1192
                    ->  Sort  (cost=16.90..16.90 rows=1 width=36) (actual time=0.087..0.087 rows=1.00 loops=8)
                          Sort Key: m.day DESC, m.occurred_at DESC, e.id DESC
                          Sort Method: top-N heapsort  Memory: 25kB
                          Buffers: shared hit=1192
                          ->  Nested Loop  (cost=0.85..16.89 rows=1 width=36) (actual time=0.013..0.081 rows=29.25 loops=8)
                                Buffers: shared hit=1192
                                ->  Index Scan using food_entries_user_food on food_entries e  (cost=0.42..8.45 rows=1 width=40) (actual time=0.010..0.021 rows=29.25 loops=8)
                                      Index Cond: ((user_id = c.user_id) AND (food_id = c.id))
                                      Index Searches: 8
                                      Buffers: shared hit=256
                                ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=28) (actual time=0.002..0.002 rows=1.00 loops=234)
                                      Index Cond: (id = e.meal_id)
                                      Index Searches: 234
                                      Buffers: shared hit=936
Planning:
  Buffers: shared hit=18
Planning Time: 0.634 ms
Execution Time: 1.137 ms
```

## Restaurants typeahead

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.010 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.029 ms
Execution Time: 0.017 ms
```

```sql
    SELECT c.id, c.name, c.archived_at IS NOT NULL AS archived, u.day AS last_used_day,
        u.*, c.category
    FROM restaurants c
    LEFT JOIN LATERAL (
    SELECT m.day, m.occurred_at
    FROM meal_restaurants mr JOIN meals m ON m.id = mr.meal_id
    WHERE mr.user_id = c.user_id AND mr.restaurant_id = c.id
    ORDER BY m.day DESC, m.occurred_at DESC
    LIMIT 1
) u ON true
    WHERE c.user_id = %(user)s AND c.archived_at IS NULL AND (lower(c.name) LIKE lower(%(prefix)s) ESCAPE '\' OR lower(%(q)s) <%% lower(c.name))
    ORDER BY lower(c.name) LIKE lower(%(prefix)s) ESCAPE '\' DESC, word_similarity(lower(%(q)s), lower(c.name)) DESC, lower(c.name), c.id
    LIMIT %(limit)s

```

```
Limit  (cost=68.80..68.80 rows=2 width=89) (actual time=0.212..0.214 rows=4.00 loops=1)
  Buffers: shared hit=189
  ->  Sort  (cost=68.80..68.80 rows=2 width=89) (actual time=0.212..0.213 rows=4.00 loops=1)
        Sort Key: ((lower(c.name) ~~ 'kitchn%'::text)) DESC, (word_similarity('kitchn'::text, lower(c.name))) DESC, (lower(c.name)), c.id
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=189
        ->  Nested Loop Left Join  (cost=17.39..68.79 rows=2 width=89) (actual time=0.069..0.206 rows=4.00 loops=1)
              Buffers: shared hit=189
              ->  Bitmap Heap Scan on restaurants c  (cost=4.51..42.96 rows=2 width=59) (actual time=0.027..0.072 rows=4.00 loops=1)
                    Recheck Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                    Filter: ((archived_at IS NULL) AND ((lower(name) ~~ 'kitchn%'::text) OR ('kitchn'::text <% lower(name))))
                    Rows Removed by Filter: 26
                    Heap Blocks: exact=1
                    Buffers: shared hit=4
                    ->  Bitmap Index Scan on restaurants_user_name_key  (cost=0.00..4.50 rows=30 width=0) (actual time=0.005..0.005 rows=30.00 loops=1)
                          Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                          Index Searches: 1
                          Buffers: shared hit=3
              ->  Limit  (cost=12.89..12.89 rows=1 width=12) (actual time=0.030..0.030 rows=1.00 loops=4)
                    Buffers: shared hit=185
                    ->  Sort  (cost=12.89..12.89 rows=1 width=12) (actual time=0.029..0.029 rows=1.00 loops=4)
                          Sort Key: m.day DESC, m.occurred_at DESC
                          Sort Method: top-N heapsort  Memory: 25kB
                          Buffers: shared hit=185
                          ->  Nested Loop  (cost=0.84..12.88 rows=1 width=12) (actual time=0.006..0.027 rows=10.75 loops=4)
                                Buffers: shared hit=185
                                ->  Index Only Scan using meal_restaurants_user_restaurant on meal_restaurants mr  (cost=0.41..4.43 rows=1 width=16) (actual time=0.003..0.004 rows=10.75 loops=4)
                                      Index Cond: ((user_id = c.user_id) AND (restaurant_id = c.id))
                                      Heap Fetches: 0
                                      Index Searches: 4
                                      Buffers: shared hit=13
                                ->  Index Scan using meals_id_kind_key on meals m  (cost=0.42..8.44 rows=1 width=28) (actual time=0.002..0.002 rows=1.00 loops=43)
                                      Index Cond: (id = mr.meal_id)
                                      Index Searches: 43
                                      Buffers: shared hit=172
Planning:
  Buffers: shared hit=16
Planning Time: 0.492 ms
Execution Time: 0.236 ms
```

## Foods near-duplicate

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.009..0.009 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.027 ms
Execution Time: 0.015 ms
```

```sql
SELECT name FROM foods
WHERE id = %(id)s AND user_id = %(user)s
FOR UPDATE

```

```
LockRows  (cost=0.29..8.32 rows=1 width=19) (actual time=0.003..0.004 rows=0.00 loops=1)
  Buffers: shared hit=2
  ->  Index Scan using foods_id_user_id_key on foods  (cost=0.29..8.31 rows=1 width=19) (actual time=0.003..0.003 rows=0.00 loops=1)
        Index Cond: ((id = '01a29765-e2f2-75cc-b3d1-ebb948222135'::uuid) AND (user_id = '019a0000-0000-7000-8000-000000000001'::uuid))
        Index Searches: 1
        Buffers: shared hit=2
Planning Time: 0.027 ms
Execution Time: 0.010 ms
```

```sql
SELECT id, name, archived_at IS NOT NULL AS archived
FROM foods
WHERE user_id = %(user)s AND lower(name) = lower(%(name)s) AND id <> %(id)s

```

```
Index Scan using foods_user_name_key on foods  (cost=0.29..8.31 rows=1 width=30) (actual time=0.006..0.006 rows=0.00 loops=1)
  Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (lower(name) = 'baked beanss'::text))
  Filter: (id <> '01a29765-e2f2-75cc-b3d1-ebb948222135'::uuid)
  Index Searches: 1
  Buffers: shared hit=2
Planning:
  Buffers: shared hit=1
Planning Time: 0.059 ms
Execution Time: 0.013 ms
```

```sql
SELECT id, name, archived_at IS NOT NULL AS archived
FROM foods
WHERE user_id = %(user)s AND lower(name) %% lower(%(name)s) AND id <> %(id)s
ORDER BY similarity(lower(name), lower(%(name)s)) DESC, lower(name), id
LIMIT %(limit)s

```

```
Limit  (cost=115.66..115.67 rows=1 width=66) (actual time=3.375..3.376 rows=1.00 loops=1)
  Buffers: shared hit=276
  ->  Sort  (cost=115.66..115.67 rows=1 width=66) (actual time=3.374..3.375 rows=1.00 loops=1)
        Sort Key: (similarity(lower(name), 'baked beanss'::text)) DESC, (lower(name)), id
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=276
        ->  Bitmap Heap Scan on foods  (cost=108.14..115.65 rows=1 width=66) (actual time=0.721..3.371 rows=1.00 loops=1)
              Recheck Cond: (lower(name) % 'baked beanss'::text)
              Rows Removed by Index Recheck: 1354
              Filter: ((id <> '01a29765-e2f2-75cc-b3d1-ebb948222135'::uuid) AND (user_id = '019a0000-0000-7000-8000-000000000001'::uuid))
              Rows Removed by Filter: 35
              Heap Blocks: exact=247
              Buffers: shared hit=276
              ->  Bitmap Index Scan on foods_name_trgm  (cost=0.00..108.14 rows=2 width=0) (actual time=0.676..0.676 rows=1390.00 loops=1)
                    Index Cond: (lower(name) % 'baked beanss'::text)
                    Index Searches: 1
                    Buffers: shared hit=29
Planning:
  Buffers: shared hit=1
Planning Time: 0.440 ms
Execution Time: 3.397 ms
```

## Restaurants near-duplicate

```sql
SELECT id, role, name, email FROM users WHERE issuer = %(issuer)s AND subject = %(subject)s
```

```
Seq Scan on users  (cost=0.00..2.50 rows=1 width=88) (actual time=0.010..0.010 rows=1.00 loops=1)
  Filter: ((issuer = 'https://issuer.test'::text) AND (subject = 'owner'::text))
  Rows Removed by Filter: 99
  Buffers: shared hit=1
Planning Time: 0.026 ms
Execution Time: 0.016 ms
```

```sql
SELECT name FROM restaurants
WHERE id = %(id)s AND user_id = %(user)s
FOR UPDATE

```

```
LockRows  (cost=0.28..8.31 rows=1 width=18) (actual time=0.006..0.006 rows=0.00 loops=1)
  Buffers: shared hit=2
  ->  Index Scan using restaurants_id_user_id_key on restaurants  (cost=0.28..8.30 rows=1 width=18) (actual time=0.005..0.006 rows=0.00 loops=1)
        Index Cond: ((id = '01a29765-e2f2-75cc-b3d1-ebb948222135'::uuid) AND (user_id = '019a0000-0000-7000-8000-000000000001'::uuid))
        Index Searches: 1
        Buffers: shared hit=2
Planning Time: 0.036 ms
Execution Time: 0.017 ms
```

```sql
SELECT id, name, archived_at IS NOT NULL AS archived
FROM restaurants
WHERE user_id = %(user)s AND lower(name) = lower(%(name)s) AND id <> %(id)s

```

```
Index Scan using restaurants_user_name_key on restaurants  (cost=0.28..8.30 rows=1 width=29) (actual time=0.006..0.006 rows=0.00 loops=1)
  Index Cond: ((user_id = '019a0000-0000-7000-8000-000000000001'::uuid) AND (lower(name) = 'blue grills'::text))
  Filter: (id <> '01a29765-e2f2-75cc-b3d1-ebb948222135'::uuid)
  Index Searches: 1
  Buffers: shared hit=2
Planning:
  Buffers: shared hit=1
Planning Time: 0.054 ms
Execution Time: 0.012 ms
```

```sql
SELECT id, name, archived_at IS NOT NULL AS archived
FROM restaurants
WHERE user_id = %(user)s AND lower(name) %% lower(%(name)s) AND id <> %(id)s
ORDER BY similarity(lower(name), lower(%(name)s)) DESC, lower(name), id
LIMIT %(limit)s

```

```
Limit  (cost=42.90..42.91 rows=1 width=65) (actual time=0.065..0.065 rows=1.00 loops=1)
  Buffers: shared hit=4
  ->  Sort  (cost=42.90..42.91 rows=1 width=65) (actual time=0.064..0.065 rows=1.00 loops=1)
        Sort Key: (similarity(lower(name), 'blue grills'::text)) DESC, (lower(name)), id
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=4
        ->  Bitmap Heap Scan on restaurants  (cost=4.51..42.89 rows=1 width=65) (actual time=0.017..0.062 rows=1.00 loops=1)
              Recheck Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
              Filter: ((id <> '01a29765-e2f2-75cc-b3d1-ebb948222135'::uuid) AND (lower(name) % 'blue grills'::text))
              Rows Removed by Filter: 29
              Heap Blocks: exact=1
              Buffers: shared hit=4
              ->  Bitmap Index Scan on restaurants_user_name_key  (cost=0.00..4.50 rows=30 width=0) (actual time=0.004..0.004 rows=30.00 loops=1)
                    Index Cond: (user_id = '019a0000-0000-7000-8000-000000000001'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=3
Planning:
  Buffers: shared hit=1
Planning Time: 0.271 ms
Execution Time: 0.075 ms
```
