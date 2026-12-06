-- Индексы для курсорной пагинации ленты трат и фильтра по тегам.
-- Составной индекс ускоряет WHERE user_id = ? AND (created_at, id) < (?, ?)
-- с сортировкой по created_at DESC, id DESC.
CREATE INDEX IF NOT EXISTS idx_transactions_user_created_id
    ON transactions (user_id, created_at DESC, id DESC);

-- GIN-индекс ускоряет фильтр по тегу (tag = ANY(tags)) и unnest(tags) для облака тегов.
CREATE INDEX IF NOT EXISTS idx_transactions_tags_gin
    ON transactions USING GIN (tags);
