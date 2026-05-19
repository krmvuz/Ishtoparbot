# Ish E'lonlar Telegram Bot

Telegram orqali ish vakansiyalarini qidirish va e'lon berish imkonini beruvchi bot.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API server + botni ishga tushirish (port 5000)
- `pnpm run typecheck` — to'liq typecheck
- `pnpm run build` — typecheck + build
- `pnpm --filter @workspace/db run push` — DB sxemasini yangilash (faqat dev)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- Bot: Telegraf 4
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (zod/v4), drizzle-zod
- Build: esbuild (CJS bundle)

## Where things live

- `lib/db/src/schema/` — DB sxemalari
  - `channels.ts` — kuzatiladigan kanallar
  - `vacancyCache.ts` — kanallardan olingan ish e'lonlari cache
  - `jobPosts.ts` — foydalanuvchi yuborgan e'lonlar (tasdiqlash kutilmoqda)
  - `botAdmins.ts` — bot adminlari
- `artifacts/api-server/src/bot/index.ts` — bot mantig'i (barcha handler-lar)

## Architecture decisions

- Bot Express serveri bilan bitta process'da ishlaydi (long polling)
- Birinchi `/start` yuborgan foydalanuvchi avtomatik admin bo'ladi
- Kanaldan kelgan xabarlar hash orqali deduplicatsiya qilinadi
- Ish qidiruvchilar (job seekers) avtomatik filtrlanadi
- Synonymlar orqali aqlli qidiruv (afitant → afitsant, afitsanka, официант)

## Product

**Foydalanuvchilar uchun:**
- 🔍 Ish qidirish — tuman + ish turi bo'yicha qidirish (max 20 ta natija)
- 📝 Ish e'lon berish — to'lov + admin tasdiqi bilan
- 💝 Danat — karta raqami orqali xayriya

**Admin uchun:**
- 📢 Kanal qo'shish — forward yoki @username/ID orqali
- 📋 Kutayotgan e'lonlar — Tasdiqlash/Rad etish tugmalari bilan
- Birinchi `/start` = avtomatik admin

## User preferences

- Admin karta: 5614684702056944 (Nosirjon Karimov)
- E'lon narxi: 10 000 so'm
- Til: O'zbek

## Gotchas

- Bot kanalda **administrator** bo'lishi kerak — aks holda kanal xabarlarini ololmaydi
- Birinchi `/start` = birinchi admin. Keyingi adminni qo'shish uchun DB'ga to'g'ridan qo'shish kerak
- `pnpm --filter @workspace/db run push` sxema o'zgarganda ishga tushirilishi kerak
