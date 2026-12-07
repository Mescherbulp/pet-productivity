-- name: CreateUser :one
INSERT INTO users (email, password_hash)
VALUES ($1, $2)
RETURNING id, email, password_hash, created_at;

-- name: GetUserByEmail :one
SELECT id, email, password_hash, created_at 
FROM users 
WHERE email = $1 LIMIT 1;

-- name: CreateTransaction :one
INSERT INTO transactions (user_id, amount, description, tags)
VALUES ($1, $2, $3, $4)
RETURNING id, user_id, amount, description, tags, created_at;

-- name: ListTransactionsPage :many
SELECT id, user_id, amount, description, tags, created_at
FROM transactions
WHERE user_id = sqlc.arg(user_id)
  AND (sqlc.arg(tag)::text = '' OR sqlc.arg(tag)::text = ANY(tags))
  AND (
    NOT sqlc.arg(has_cursor)::bool
    OR (created_at, id) < (sqlc.arg(before_time)::timestamptz, sqlc.arg(before_id)::uuid)
  )
ORDER BY created_at DESC, id DESC
LIMIT sqlc.arg(page_limit);

-- name: ListTags :many
SELECT t.tag::text AS tag, COUNT(*)::int AS count
FROM transactions
CROSS JOIN LATERAL unnest(transactions.tags) AS t(tag)
WHERE transactions.user_id = sqlc.arg(user_id)
GROUP BY t.tag
ORDER BY count DESC, t.tag ASC
LIMIT 50;

-- name: ListAllTransactions :many
SELECT id, user_id, amount, description, tags, created_at
FROM transactions
WHERE user_id = $1
ORDER BY created_at DESC;

-- name: CreatePomodoroSession :one
INSERT INTO pomodoro_sessions (user_id, task_description, duration_minutes)
VALUES ($1, $2, $3)
RETURNING id, user_id, task_description, duration_minutes, completed_at;

-- name: GetTodayPomodoroStats :one
SELECT 
    COALESCE(SUM(duration_minutes), 0)::int AS total_minutes,
    COUNT(id)::int AS total_sessions
FROM pomodoro_sessions
WHERE user_id = sqlc.arg(user_id)
  AND (completed_at AT TIME ZONE sqlc.arg(timezone)::text)::date = (NOW() AT TIME ZONE sqlc.arg(timezone)::text)::date;


-- name: CreateHabit :one
INSERT INTO habits (user_id, title, points)
VALUES ($1, $2, $3)
RETURNING id, user_id, title, points, created_at;

-- name: ListHabits :many
SELECT id, user_id, title, points, created_at
FROM habits
WHERE user_id = $1
ORDER BY created_at ASC;

-- name: LogHabit :exec
INSERT INTO habit_logs (habit_id, user_id, completed_date)
VALUES ($1, $2, $3)
ON CONFLICT (habit_id, completed_date) DO NOTHING;

-- name: UnlogHabit :exec
DELETE FROM habit_logs
WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3;

-- name: GetHabitLogs :many
SELECT habit_id, completed_date
FROM habit_logs
WHERE user_id = $1 AND completed_date >= $2 AND completed_date <= $3;

-- name: GetFinanceSummary :one
SELECT 
    COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0)::float8 AS income,
    COALESCE(SUM(CASE WHEN amount < 0 THEN amount ELSE 0 END), 0)::float8 AS expense
FROM transactions
WHERE user_id = sqlc.arg(user_id)
  AND created_at >= sqlc.arg(start_time)
  AND created_at < sqlc.arg(end_time);

-- name: GetPomodoroTotalTime :one
SELECT COALESCE(SUM(duration_minutes), 0)::int
FROM pomodoro_sessions
WHERE user_id = $1;

-- name: GetHabitsTotalPoints :one
SELECT COALESCE(SUM(h.points), 0)::int
FROM habit_logs hl
JOIN habits h ON hl.habit_id = h.id
WHERE hl.user_id = $1;

-- name: DeleteTransaction :exec
DELETE FROM transactions 
WHERE id = $1 AND user_id = $2;

-- name: UpdateHabit :exec
UPDATE habits 
SET title = $3 
WHERE id = $1 AND user_id = $2;

-- name: DeleteHabit :exec
DELETE FROM habits 
WHERE id = $1 AND user_id = $2;

-- name: GetExpensesByTag :many
WITH expanded AS (
    SELECT 
        unnest(CASE 
                   WHEN cardinality(COALESCE(tags, ARRAY[]::text[])) = 0 
                   THEN ARRAY['Другое'] 
                   ELSE tags 
               END)::text AS tag,
        ABS(amount) AS amount
    FROM transactions
    WHERE user_id = sqlc.arg(user_id)
      AND amount < 0
      AND created_at >= sqlc.arg(start_time)
      AND created_at < sqlc.arg(end_time)
)
SELECT 
    tag,
    SUM(amount)::float8 AS total
FROM expanded
GROUP BY tag
ORDER BY total DESC;

-- name: GetHabitHeatmap :many
SELECT
    completed_date::date,
    COUNT(habit_id)::int AS count
FROM habit_logs
WHERE
    user_id = $1 AND
    completed_date >= date_trunc('day', NOW() - INTERVAL '1 year')
GROUP BY completed_date
ORDER BY completed_date;

-- name: GetUserHistoryForML :many
SELECT description, tags
FROM transactions
WHERE user_id = $1 AND cardinality(tags) > 0;

-- name: ListBudgets :many
SELECT
    b.id,
    b.user_id,
    b.tag,
    b.monthly_limit::float8 AS monthly_limit,
    b.created_at,
    COALESCE((
        SELECT SUM(ABS(t.amount))::float8
        FROM transactions t
        WHERE t.user_id = b.user_id
          AND t.amount < 0
          AND b.tag = ANY(t.tags)
          AND t.created_at >= sqlc.arg(start_time)
          AND t.created_at < sqlc.arg(end_time)
    ), 0)::float8 AS spent
FROM budgets b
WHERE b.user_id = sqlc.arg(user_id)
ORDER BY b.created_at ASC;

-- name: UpsertBudget :one
INSERT INTO budgets (user_id, tag, monthly_limit)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, tag) DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit
RETURNING id, user_id, tag, monthly_limit::float8 AS monthly_limit, created_at;

-- name: DeleteBudget :exec
DELETE FROM budgets
WHERE id = $1 AND user_id = $2;

-- name: GetDaySummary :one
SELECT
    COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0)::float8 AS income,
    COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0)::float8 AS expense
FROM transactions
WHERE user_id = sqlc.arg(user_id)
  AND created_at >= sqlc.arg(start_time)
  AND created_at < sqlc.arg(end_time);
