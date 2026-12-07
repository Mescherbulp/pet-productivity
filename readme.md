# Be_better²

[![CI](https://github.com/mescherbulp/pet-productivity/actions/workflows/ci.yml/badge.svg)](https://github.com/mescherbulp/pet-productivity/actions/workflows/ci.yml)

Личный трекер продуктивности: финансы, привычки, Pomodoro и месячная сводка.  
Backend — Go + PostgreSQL, frontend — React + TypeScript, всё запускается через Docker Compose.

## Возможности

- **Финансы** — ввод трат одной строкой (`-450 кофе #еда`), автодополнение тегов, облако тегов, фильтр по тегу, курсорная пагинация, экспорт в CSV.
- **Лента как в мессенджере** — разделители по дням («3 ноября»), по клику на дату показывается точная сумма за день.
- **Бюджеты** — необязательные месячные лимиты по уже существующим тегам с прогрессом и предупреждением о перерасходе.
- **Привычки** — недельная сетка, отметки по дням, серия и тепловая карта за год.
- **Pomodoro** — таймер с сохранением сессий и статистикой за сегодня.
- **Сводка** — доходы и расходы за выбранный месяц, разбивка по тегам, время в фокусе и очки привычек.
- **PWA и офлайн** — приложение устанавливается на телефон; траты, добавленные без сети, сохраняются в очередь и отправляются при восстановлении соединения.

## Стек

| Слой | Технологии |
| --- | --- |
| Backend | Go 1.26, chi, pgx, sqlc, JWT (`golang-jwt`), bcrypt |
| База данных | PostgreSQL 15, миграции через `golang-migrate` |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 3, Recharts, `vite-plugin-pwa` |
| Инфраструктура | Docker Compose, Caddy, Nginx, GitHub Actions |

## Структура проекта

```text
.
├── cmd/api/                 # точка входа backend
├── internal/
│   ├── config/              # загрузка переменных окружения
│   ├── delivery/http/       # HTTP-хендлеры и middleware
│   ├── domain/              # сущности и интерфейсы
│   ├── repository/postgres/ # sqlc-запросы и сгенерированный код
│   └── usecase/             # бизнес-логика
├── migrations/              # SQL-миграции (up/down)
├── frontend/src/
│   ├── api/                 # клиенты API и офлайн-очередь
│   ├── components/          # Layout, ErrorBoundary, графики
│   ├── pages/               # Finance, Budgets, Habits, Pomodoro, Analytics, Auth
│   └── lib/                 # форматирование денег и дат
├── deploy/                  # Dockerfile'ы, Caddyfile, скрипт бэкапа
├── docker-compose.yml       # прод-окружение
└── docker-compose.override.yml # локальные порты (не в git, создаётся при необходимости)
```

## Быстрый старт (Docker)

Требования: Docker и Docker Compose.

1. Создайте `.env` на основе примера:

   ```bash
   cp .env.example .env
   ```

2. Заполните `DB_PASSWORD` и `JWT_SECRET` (сгенерировать секрет можно так: `openssl rand -base64 48`).

3. Для локального запуска по HTTP отключите secure-cookie:

   ```dotenv
   COOKIE_SECURE=false
   ```

4. Поднимите приложение:

   ```bash
   docker compose up --build
   ```

5. Откройте [http://localhost:8000](http://localhost:8000).

При старте автоматически применяются миграции, после чего запускаются backend, frontend и Caddy.

> `COOKIE_SECURE=true` обязателен в проде за HTTPS: иначе браузер не отправит cookie с JWT.  
> Файлы `.env`, `.env.dev` и `docker-compose.override.yml` не коммитятся — в git попадает только `.env.example`.

## Локальная разработка без Docker

Понадобятся PostgreSQL 15+, Go 1.26+ и Node.js 22+.

1. Поднимите базу:

   ```bash
   docker run --name productivity-db \
     -e POSTGRES_USER=postgres \
     -e POSTGRES_PASSWORD=secret \
     -e POSTGRES_DB=productivity \
     -p 5432:5432 -d postgres:15-alpine
   ```

2. Установите [golang-migrate](https://github.com/golang-migrate/migrate) (например, `brew install golang-migrate`) и примените миграции:

   ```bash
   migrate -path migrations \
     -database "postgres://postgres:secret@localhost:5432/productivity?sslmode=disable" up
   ```

3. Создайте `.env` в корне с настройками backend:

   ```dotenv
   PG_URL=postgres://postgres:secret@localhost:5432/productivity?sslmode=disable
   JWT_SECRET=dev-secret-change-me
   COOKIE_SECURE=false
   HTTP_PORT=8080
   ```

4. Запустите backend:

   ```bash
   go run ./cmd/api
   ```

5. Во втором терминале запустите frontend:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

Vite проксирует `/api/*` на `http://localhost:8080` (как Caddy в проде), поэтому frontend доступен на `http://localhost:5173`.

## Переменные окружения

| Переменная | Обязательна | По умолчанию | Назначение |
| --- | --- | --- | --- |
| `PG_URL` | да | — | Строка подключения к PostgreSQL для backend |
| `JWT_SECRET` | да | — | Секрет подписи JWT; без него backend не стартует |
| `HTTP_PORT` | нет | `8080` | Порт backend |
| `COOKIE_SECURE` | нет | `false` | Отправлять cookie только по HTTPS |
| `DB_USER` | для compose | `postgres` | Пользователь БД |
| `DB_PASSWORD` | для compose | `secret` | Пароль БД |
| `DB_NAME` | для compose | `productivity` | Имя БД |
| `BACKUP_INTERVAL_HOURS` | нет | `24` | Интервал бэкапов |
| `BACKUP_KEEP_DAYS` | нет | `7` | Сколько дней хранить бэкапы |

## API

Все защищённые запросы используют httpOnly-cookie `jwt`, которая ставится при логине.  
В проде Caddy проксирует `/api/*` в backend, поэтому снаружи пути выглядят как `/api/finance/...`.

### Публичные

| Метод | Путь | Описание |
| --- | --- | --- |
| `POST` | `/api/register` | Регистрация `{ "email", "password" }` |
| `POST` | `/api/login` | Вход, устанавливает cookie `jwt` |
| `POST` | `/api/logout` | Выход, очищает cookie |
| `GET` | `/healthz` | Проверка доступности БД (напрямую в backend, не через `/api`) |

### Защищённые

| Метод | Путь | Описание |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Текущий пользователь |
| `GET` | `/api/finance/transactions?limit=50&tag=еда&before=...&before_id=...` | Лента трат с курсором |
| `POST` | `/api/finance/transactions` | Добавить трату `{ "text": "-450 кофе #еда" }` |
| `DELETE` | `/api/finance/transactions/{id}` | Удалить трату |
| `GET` | `/api/finance/transactions/day?date=2026-12-03&tz=Europe/Moscow` | Суммы за день |
| `GET` | `/api/finance/transactions/suggest?text=кофе` | Подсказка тегов |
| `GET` | `/api/finance/transactions/export` | Экспорт всех трат в CSV |
| `GET` | `/api/finance/tags` | Теги и количество трат |
| `GET` | `/api/finance/budgets?tz=Europe/Moscow` | Бюджеты и расходы за текущий месяц |
| `PUT` | `/api/finance/budgets` | Создать/обновить лимит `{ "tag": "еда", "monthly_limit": 20000 }` |
| `DELETE` | `/api/finance/budgets/{id}` | Удалить лимит |
| `GET` | `/api/habits` | Список привычек |
| `POST` | `/api/habits` | Создать привычку `{ "title", "points" }` |
| `POST` | `/api/habits/{id}/toggle` | Отметка дня `{ "date": "2026-12-03", "is_completed": true }` |
| `PUT` | `/api/habits/{id}` | Переименовать `{ "title" }` |
| `DELETE` | `/api/habits/{id}` | Удалить привычку |
| `GET` | `/api/habits/heatmap` | Данные тепловой карты |
| `POST` | `/api/pomodoro/finish` | Сохранить сессию `{ "task_description", "duration_minutes" }` |
| `GET` | `/api/pomodoro/today?tz=Europe/Moscow` | Статистика за сегодня |
| `GET` | `/api/analytics/summary?month=2026-12&tz=Europe/Moscow` | Сводка за месяц |

## Формат ввода трат

```text
<сумма> <описание> [#теги...]
```

- Положительная сумма — доход, отрицательная — расход.
- Разделитель дробной части — точка: `-150.50`.
- Теги начинаются с `#` и не попадают в описание.

Примеры:

```text
-450 кофе с другом #еда #друзья
+120000 зарплата #работа
-3200 продукты #еда
```

## Тесты и проверки

```bash
# backend
go build ./...
go vet ./...
go test ./...

# frontend
cd frontend
npm ci
npx tsc -b
npm run lint
npm run build
```

CI (`.github/workflows/ci.yml`) выполняет все эти шаги для push в `main` и pull request.  
Деплой (`.github/workflows/deploy.yml`) запускается только после успешного CI для `main`.

## Миграции

Миграции лежат в `migrations/` и применяются контейнером `migrate` при каждом `docker compose up`.

Добавление схемы:

```bash
migrate create -ext sql -dir migrations -seq add_something
```

После изменения `internal/repository/postgres/query.sql` перегенерируйте sqlc-код:

```bash
sqlc generate
```

## Бэкапы и восстановление

Сервис `backup` ежедневно делает `pg_dump` в формате custom в папку `./backups` и удаляет архивы старше `BACKUP_KEEP_DAYS` дней.

```bash
# список бэкапов
ls -lh backups/

# восстановление (остановите backend, чтобы не было записи во время restore)
docker compose stop backend
docker compose exec -T db sh -c 'pg_restore --clean --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backups/<file>.dump
docker compose start backend
```

## Деплой

Прод-схема:

1. Push в `main`.
2. GitHub Actions запускает CI.
3. При успешном CI workflow деплоя заходит по SSH на сервер.
4. На сервере выполняется `git reset --hard origin/main` и `docker compose up --build -d`.

Секреты репозитория: `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`, `SERVER_PORT`.
