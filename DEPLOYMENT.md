# Railway ga Deploy qilish

## 1. GitHub repoga push qilish

GitHub personal access token olish: https://github.com/settings/tokens/new  
Kerakli permission: **repo** (to'liq)

```bash
./scripts/setup-github.sh <GITHUB_USERNAME> <REPO_NAME> <GITHUB_TOKEN>

# Misol:
./scripts/setup-github.sh nosirjon ish-elonlar-bot ghp_xxxxxxxxxxxx
```

---

## 2. Railway da project ochish

1. https://railway.app ga kiring (GitHub bilan login)
2. **New Project** → **Deploy from GitHub repo**
3. Repongizni tanlang
4. Railway avtomatik `railway.toml` ni topib build qiladi

---

## 3. PostgreSQL qo'shish

Railway dashboard → project → **+ New** → **Database** → **PostgreSQL**

`DATABASE_URL` avtomatik `api-server` ga ulanadi.

---

## 4. Environment variables sozlash

Railway dashboard → project → **Variables** bo'limiga quyidagilarni qo'shing:

| Kalit | Qiymat |
|-------|--------|
| `TELEGRAM_BOT_TOKEN` | BotFather dan olingan token |
| `SESSION_SECRET` | Tasodifiy uzun satr (masalan UUID) |
| `NODE_ENV` | `production` |

> `DATABASE_URL` va `PORT` Railway tomonidan avtomatik beriladi.

---

## 5. DB jadvallarini yaratish (birinchi marta)

Deploy tugagach Railway → project → **api-server** → **Settings** → **Deploy** →  
**Deploy Command** ni vaqtinchalik:

```
node -e "require('./artifacts/api-server/dist/index.mjs')"
```

Yoki Railway Console orqali:

```bash
pnpm --filter @workspace/db run push
```

---

## 6. Bot sozlamalari

Birinchi marta botga `/start` yuboring — siz avtomatik **admin** bo'lasiz.

Kanallarni qo'shish uchun:
1. Botni kanalingizga **admin** qilib qo'shing
2. Botda **📢 Kanal qo'shish** tugmasini bosing
3. Kanaldan xabarni forward qiling

---

## Keyingi deploylar

GitHub `main` branchiga push qilganingizda Railway **avtomatik** yangi versiyani deploy qiladi.

```bash
git add .
git commit -m "yangilanish"
git push origin main
```
