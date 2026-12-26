![Баннер проекта MiniMarket API](assets/banner.png)

Учебный REST API для каталога товаров и управления учётными записями. Покупатели могут просматривать каталог, администраторы — добавлять, изменять и удалять товары. Приложение написано на TypeScript с использованием NestJS, Prisma и PostgreSQL. Сессии хранятся в базе данных.

[Локальный запуск](#локальный-запуск) · [Первый запрос](#первый-запрос) · [Маршруты](#маршруты) · [Тесты и CI](#тесты-и-ci) · [Развёртывание в Docker](#развёртывание-в-docker)

## Локальный запуск

Понадобятся Node.js 24, pnpm 12.23.0 и Docker с Compose. Все команды выполняйте из корня репозитория. Если проект уже клонирован, перейдите к настройке `.env`.

```bash
git clone --branch develop https://github.com/MuhametshinDenis/devops-course-project-01-api-with-ci-cd.git
cd devops-course-project-01-api-with-ci-cd
cp -n .env.example .env
```

В созданном файле `.env` замените `YOUR_PASSWORD` на пароль для локальной базы. Остальные значения из [шаблона](.env.example) можно оставить по умолчанию. Приложение и Prisma собирают `DATABASE_URL` из переменных `DATABASE_*`. Если пароль содержит специальные символы URL, укажите в `DATABASE_URL` строку подключения с URL-кодированным паролем.

[Docker Compose](docker-compose.yml) запускает PostgreSQL 17 на `127.0.0.1:5432`. API запускается на хосте. Порт API по умолчанию — `8000`, его можно изменить через `APPLICATION_API_PORT` в `.env`.

```bash
pnpm install --frozen-lockfile
docker compose up -d --wait postgres
pnpm db:generate
pnpm db:migrate
pnpm dev
```

`db:generate` создаёт клиент Prisma в `src/generated/prisma`, а `db:migrate` применяет миграции из [prisma/migrations](prisma/migrations). Режим `dev` перезапускает API при изменении кода.

Откройте [Swagger UI](http://localhost:8000/docs) или скачайте [схему OpenAPI](http://localhost:8000/docs-json). Если изменили порт, замените его в адресах и в переменной `baseUrl` в HTTP-примерах.

Чтобы остановить API, нажмите Ctrl+C. Команда `docker compose down` остановит PostgreSQL и сохранит данные в томе `postgres_data`.

## Первый запрос

На пустой базе **сначала создайте администратора** через `POST /init`. Если первым зарегистрируется покупатель, инициализация уже вернёт `409 Conflict`. Для регистрации и инициализации нужен пароль длиной от 12 до 128 символов.

В другом терминале выполните команды ниже. Учётные данные в примере предназначены для локальной проверки.

```bash
api=http://localhost:8000
credentials='{"email":"admin@example.com","password":"local-admin-password"}'
cookies=$(mktemp)

curl -i -H 'Content-Type: application/json' -d "$credentials" "$api/init"
curl -i -c "$cookies" -H 'Content-Type: application/json' -d "$credentials" "$api/auth/sign-in"
curl -b "$cookies" "$api/me"
curl -b "$cookies" "$api/products"
curl -i -b "$cookies" -X POST "$api/auth/sign-out"
rm "$cookies"
```

При первом вызове `/init` вернёт `201 Created`. После входа `/me` покажет профиль с ролью `ADMIN`, а `/products` на пустой базе вернёт `[]`. Выход завершит сессию на сервере.

В Swagger UI выполните вход перед защищёнными запросами. Браузер передаст cookie `__Host-sid` автоматически. Для локальной проверки используйте `localhost`, поскольку cookie имеет флаги `Secure` и `HttpOnly`.

### Примеры для WebStorm

1. В [init.http](http/init.http) задайте `adminPassword` и создайте первого администратора.
2. В [auth.http](http/auth.http) укажите данные администратора и выполните вход. Для нового покупателя используйте отдельный адрес и запрос регистрации.
3. Скопируйте из заголовка `Set-Cookie` только пару `__Host-sid=…` в переменную `sessionCookie` локального окружения WebStorm в `http/http-client.private.env.json`. Примеры передают cookie явно.
4. В [products.http](http/products.http) создайте товар и подставьте его `id` в `productId` для чтения, изменения и удаления.

## Маршруты

| Метод и путь | Доступ | Действие |
| --- | --- | --- |
| `POST /init` | Пока таблица пользователей пуста | Создать первого администратора |
| `POST /auth/sign-up` | Все | Зарегистрировать покупателя и открыть сессию |
| `POST /auth/sign-in` | Все | Войти и получить cookie сессии |
| `GET /me` | Любая активная сессия | Получить свой профиль |
| `POST /auth/sign-out` | Любая активная сессия | Завершить текущую сессию |
| `GET /products`, `GET /products/:id` | `CUSTOMER`, `ADMIN` | Получить каталог или один товар |
| `POST /products` | `ADMIN` | Создать товар |
| `PATCH /products/:id` | `ADMIN` | Изменить переданные поля |
| `DELETE /products/:id` | `ADMIN` | Удалить товар |

Для создания товара нужны `name`, `description` и `priceMinor`. Цена задаётся целым числом в минимальных единицах валюты. Например, `129900` копеек — это 1 299 рублей. Чтобы убрать изображение, передайте `"imageUrl": null` в запросе `PATCH`.

## Тесты и CI

После установки зависимостей и генерации клиента Prisma запустите проверки из корня проекта. Для unit-тестов работающая база данных не нужна.

```bash
pnpm test
pnpm lint
pnpm format:check
```

Для запуска тестов при изменении файлов используйте `pnpm test:watch`, для отчёта о покрытии — `pnpm test:cov`.

[GitHub Actions](.github/workflows/ci.yml) при каждом пуше в `develop` устанавливает зависимости по lock-файлу, генерирует клиент Prisma и запускает unit-тесты, Oxlint и проверку форматирования Prettier.

### Сквозные тесты

Тесты из [test/](test/) подключаются к PostgreSQL, создают пользователей и товары, меняют роли и удаляют тестовые записи. Используйте отдельную тестовую базу. Для локального PostgreSQL из Compose создайте её один раз и укажите адрес в текущем терминале.

```bash
docker compose exec postgres sh -c 'createdb -U "$POSTGRES_USER" minimarket_test'
export DATABASE_URL='postgres://username:YOUR_PASSWORD@localhost:5432/minimarket_test?schema=public'
pnpm db:migrate
pnpm test:e2e
unset DATABASE_URL
```

Замените `username` и `YOUR_PASSWORD` на значения из своего `.env`. Если тестовая база уже существует, пропустите команду `createdb`.

## Развёртывание в Docker

[Dockerfile](Dockerfile) содержит отдельный этап `migration` для применения миграций и финальный образ API. Подготовьте PostgreSQL и передайте обеим командам запуска переменную окружения `DATABASE_URL` с адресом базы, доступным из контейнеров. Внутри контейнера `localhost` указывает на сам контейнер.

```bash
docker build --target migration -t minimarket-migration .
docker build -t minimarket-api .
docker run --rm -e DATABASE_URL minimarket-migration
docker run -d --name minimarket-api -e DATABASE_URL -p 127.0.0.1:8000:8000 minimarket-api
```

Запускайте API после успешного применения миграций. Для просмотра логов используйте `docker logs -f minimarket-api`. На новой базе создайте администратора через `POST /init` до открытия публичного доступа. Для внешних клиентов настройте HTTPS на обратном прокси, чтобы браузер передавал защищённую cookie сессии.

Для запуска собранного API без контейнера выполните `pnpm build` и `pnpm start:prod` после генерации клиента Prisma и применения миграций.
