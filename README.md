# SLIME FACTORY — Telegram Bot, Backend API & Web Admin Panel

Платформа електронної комерції в Telegram для створення індивідуальних сенсорних десертів (піца, пончик, морозиво, капкейк, торт) для дітей 4–8 років (покупець — дорослий 18+, мова — українська, валюта — UAH ₴).

---

## 1. Архітектура та технологічний стек

- **Telegram Bot:** Node.js + TypeScript + `grammY` (inline-клавіатури, контактна кнопка телефону, блокування повторних натискань, збереження чернеток).
- **Backend API:** `Fastify` (REST API для адмін-панелі, webhook для Telegram і Monobank, роздача статичної адмін-панелі).
- **База даних:** `MongoDB Atlas` + `Mongoose`.
- **Оплата:** `Monobank Acquiring` з перевіркою ECDSA-підпису (`X-Sign`) та вбудованим `mock` режимом для локального тестування.
- **Адмін-панель:** `React + Vite` (управління замовленнями, статусами, аналітикою, бюджетами, продуктами та опціями конструктора без змін коду).
- **Хостинг:** `Render` (єдиний Web Service з автодеплоєм через `render.yaml`).

---

## 2. Локальний запуск

1. Скопіюйте `.env.example` у `.env` та заповніть змінні:
   - `MONGODB_URI` — рядок підключення до MongoDB Atlas (або локальної MongoDB)
   - `TELEGRAM_BOT_TOKEN` — токен від `@BotFather`
   - `TELEGRAM_BOT_MODE=polling` (для локальної розробки)
   - `PAYMENT_PROVIDER=mock` (для локального тестування без реального списання коштів)
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_JWT_SECRET`
2. Встановіть залежності та зберіть проєкт:
   ```bash
   npm install
   npm --prefix admin install
   npm run build
   ```
3. Запустіть сервер + бот:
   ```bash
   npm run dev
   ```
   Адмін-панель доступна за адресою `http://localhost:3000` (або в режимі розробки `npm run dev:admin` на `http://localhost:5173`).

---

## 3. Деплой на Render + MongoDB Atlas

### Крок 1: MongoDB Atlas
1. Створіть безкоштовний або продакшн-кластер у [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Створіть користувача БД та додайте IP-адреси Render (або `0.0.0.0/0` із сильним паролем і TLS) у Network Access.
3. Скопіюйте `SRV` connection string у `MONGODB_URI`.

### Крок 2: Render
1. Підключіть репозиторій на [Render](https://render.com) через **Blueprint** (`render.yaml`) або створіть **Web Service**:
   - **Build Command:** `npm ci --include=dev && npm --prefix admin ci --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
2. Встановіть обовʼязкові змінні середовища:
   - `MONGODB_URI`
   - `PUBLIC_BASE_URL` (наприклад, `https://slime-factory.onrender.com`)
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_BOT_MODE=webhook`
   - `ADMIN_TELEGRAM_IDS` (Telegram ID власника через кому)
   - `PAYMENT_PROVIDER=monobank`
   - `MONOBANK_TOKEN`
   - `ADMIN_PASSWORD`
3. Після старту сервіс автоматично:
   - підключиться до MongoDB Atlas,
   - засіє початковий каталог (якщо БД порожня),
   - зареєструє Telegram Webhook на `${PUBLIC_BASE_URL}/api/telegram/webhook`.

---

## 4. Інструкція адміністратора

1. Відкрийте `${PUBLIC_BASE_URL}` у браузері та увійдіть під логіном/паролем адміністратора.
2. **Замовлення:** переглядайте всі замовлення, фільтруйте за статусом, відкривайте детальну специфікацію виробництва та змінюйте статус (`Очікує виготовлення` → `У виробництві` → `Готовий до відправки` → `Відправлено` → `Виконано`). При зміні статусу клієнт автоматично отримує сповіщення в Telegram.
3. **Продукти та бюджети:** змінюйте базові ціни, тексти безпеки, вмикайте/вимикайте товари або додавайте нові категорії.
4. **Конструктор і ціни:** керуйте текстурами, кольорами, ароматами, декором, пакуванням та персональними написами без зміни вихідного коду.

---

## 5. Резервне копіювання та відновлення (MongoDB Atlas)

- **Автоматичні бекапи:** У MongoDB Atlas увімкніть Cloud Backup (на рівнях M10+ доступний безперервний Point-in-Time Recovery; на M0 використовуйте регулярний `mongodump`).
- **Ручний експорт:**
  ```bash
  mongodump --uri="$MONGODB_URI" --out=./backup-$(date +%F)
  ```
- **Відновлення:**
  ```bash
  mongorestore --uri="$MONGODB_URI" --drop ./backup-YYYY-MM-DD
  ```

---

## 6. Тестування

```bash
npm test
```

Тести перевіряють серверний розрахунок цін, контроль бюджету, «Завершити швидко» (значення за замовчуванням), захист від дублювання замовлень, перевірку ECDSA-підпису Monobank webhook, ідемпотентність платежів, адмін-авторизацію та зміну статусів замовлень.
