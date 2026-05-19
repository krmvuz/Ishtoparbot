import { Telegraf, Markup, Context } from "telegraf";
import { message } from "telegraf/filters";
import { db } from "@workspace/db";
import {
  channelsTable,
  vacancyCacheTable,
  jobPostsTable,
  botAdminsTable,
} from "@workspace/db";
import { eq, ilike, or, and, desc, sql } from "drizzle-orm";
import crypto from "crypto";
import { logger } from "../lib/logger";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is required");

const bot = new Telegraf(TOKEN);

const CARD_NUMBER = "5614684702056944";
const CARD_OWNER = "Nosirjon Karimov";
const POST_PRICE = "10 000 so'm";
const MAX_RESULTS = 20;

// ─── Conversation state ───────────────────────────────────────────────────────
interface UserState {
  step: string;
  data: Record<string, string>;
}
const states = new Map<number, UserState>();

// ─── Synonym dictionary ───────────────────────────────────────────────────────
const synonymMap: Record<string, string[]> = {
  moyka: ["moyka", "мойка", "avto moyka", "машина мойка"],
  "pasuda moyka": ["pasuda moyka", "idish yuvuvchi", "посудомойщик", "посудомойщица", "idish yuv"],
  afitant: ["afitant", "afitsant", "afitsanka", "официант", "официантка", "ofitsiant"],
  oshpaz: ["oshpaz", "повар", "поварёнок", "povar", "pazandachi"],
  kassir: ["kassir", "кассир"],
  sotuvchi: ["sotuvchi", "продавец", "продавщица", "sotuv"],
  haydovchi: ["haydovchi", "водитель", "shofyor"],
  qorovul: ["qorovul", "охранник", "security"],
  barista: ["barista", "бариста"],
  admin: ["admin", "administrator", "администратор"],
  buxgalter: ["buxgalter", "бухгалтер"],
  kuryer: ["kuryer", "курьер", "yetkazib beruvchi"],
  tozalovchi: ["tozalovchi", "уборщик", "уборщица"],
  dasturchi: ["dasturchi", "programmer", "developer"],
  dizayner: ["dizayner", "дизайнер", "designer"],
  tikuvchi: ["tikuvchi", "швея", "portnixa"],
  konditer: ["konditer", "кондитер"],
};

const JOB_SEEKER_PATTERNS = [
  "ish qidiraman",
  "ish izlayman",
  "menga ish kerak",
  "ish topmoqchiman",
  "joyi bormi",
  "резюме",
  "rezyume",
  "cv yuboraman",
  "meni qabul qiling",
  "ishga oling",
  "ishchi emas, ish",
  "ish kerак",
  "ish kerak",
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function hashText(text: string): string {
  const normalized = text.toLowerCase().trim().replace(/\s+/g, " ");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

function isJobSeeker(text: string): boolean {
  const lower = text.toLowerCase();
  return JOB_SEEKER_PATTERNS.some((p) => lower.includes(p));
}

function stripLinks(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/t\.me\/\S+/g, "")
    .replace(/@\w+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildSearchConditions(query: string) {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1);
  if (words.length === 0) return null;

  const perWordConditions = words.map((word) => {
    const syns = new Set<string>([word]);
    for (const [key, synonyms] of Object.entries(synonymMap)) {
      const allTerms = [key, ...synonyms];
      if (allTerms.some((t) => t.includes(word) || word.includes(t))) {
        synonyms.forEach((s) => syns.add(s));
        syns.add(key);
      }
    }
    const conditions = [...syns].map((s) =>
      ilike(vacancyCacheTable.text, `%${s}%`)
    );
    return or(...conditions);
  });

  return and(
    eq(vacancyCacheTable.isActive, true),
    ...perWordConditions.filter((c): c is NonNullable<typeof c> => c !== undefined)
  );
}

async function checkIsAdmin(telegramId: number | string): Promise<boolean> {
  const id = String(telegramId);
  const result = await db
    .select({ id: botAdminsTable.id })
    .from(botAdminsTable)
    .where(eq(botAdminsTable.telegramId, id))
    .limit(1);
  return result.length > 0;
}

async function getAllAdminIds(): Promise<string[]> {
  const admins = await db
    .select({ telegramId: botAdminsTable.telegramId })
    .from(botAdminsTable);
  return admins.map((a) => a.telegramId);
}

async function getAdminCount(): Promise<number> {
  const result = await db
    .select({ count: sql<string>`count(*)` })
    .from(botAdminsTable);
  return Number(result[0]?.count ?? 0);
}

// ─── Keyboards ────────────────────────────────────────────────────────────────
const userMenu = Markup.keyboard([
  ["🔍 Ish qidirish"],
  ["📝 Ish e'lon berish"],
  ["💝 Danat"],
]).resize();

const adminMenu = Markup.keyboard([
  ["📢 Kanal qo'shish", "📋 Kutayotgan e'lonlar"],
  ["🔍 Ish qidirish", "📝 Ish e'lon berish"],
  ["💝 Danat"],
]).resize();

const cancelMenu = Markup.keyboard([["❌ Bekor qilish"]]).resize();

// ─── /start ───────────────────────────────────────────────────────────────────
bot.start(async (ctx) => {
  const userId = ctx.from.id;
  const name = ctx.from.first_name || "Foydalanuvchi";

  const count = await getAdminCount();
  if (count === 0) {
    await db.insert(botAdminsTable).values({
      telegramId: String(userId),
      username: ctx.from.username ?? null,
      firstName: ctx.from.first_name ?? null,
    });
    await ctx.reply(
      `🎉 Xush kelibsiz, ${name}!\n\n` +
        `Siz botning birinchi admini sifatida avtomatik ro'yxatdan o'tdingiz.\n\n` +
        `🆔 Sizning Telegram ID'ingiz: <code>${userId}</code>`,
      { parse_mode: "HTML", ...adminMenu }
    );
    return;
  }

  const isAdm = await checkIsAdmin(userId);
  if (isAdm) {
    await ctx.reply(
      `👋 Xush kelibsiz, ${name}!\n\nSiz admin sifatida kirdiniz.`,
      adminMenu
    );
  } else {
    await ctx.reply(
      `👋 Assalomu alaykum, ${name}!\n\n` +
        `Bu bot orqali ish vakansiyalarini topish va e'lon berish mumkin.\n\n` +
        `Quyidagi bo'limdan birini tanlang:`,
      userMenu
    );
  }
});

// ─── /myid ────────────────────────────────────────────────────────────────────
bot.command("myid", async (ctx) => {
  await ctx.reply(
    `🆔 Sizning Telegram ID'ingiz: <code>${ctx.from.id}</code>`,
    { parse_mode: "HTML" }
  );
});

// ─── Channel post monitoring (bot member yoki admin bo'lsa) ──────────────────
bot.on("channel_post", async (ctx) => {
  try {
    const post = ctx.channelPost;
    const channelId = String(post.chat.id);
    const text =
      ("text" in post ? post.text : undefined) ??
      ("caption" in post ? (post.caption as string | undefined) : undefined) ??
      "";

    if (!text || text.length < 15) return;
    if (isJobSeeker(text)) return;

    const hash = hashText(text);
    await db
      .insert(vacancyCacheTable)
      .values({
        channelId,
        messageId: post.message_id,
        text,
        textHash: hash,
        isActive: true,
      })
      .onConflictDoNothing();

    logger.info({ channelId, messageId: post.message_id }, "Vacancy cached from channel");
  } catch (err) {
    logger.error({ err }, "Error handling channel_post");
  }
});

// ─── Message handler ──────────────────────────────────────────────────────────
bot.on("message", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  const msg = ctx.message;
  const state = states.get(userId);
  const isAdm = await checkIsAdmin(userId);
  const menuKeyboard = isAdm ? adminMenu : userMenu;

  // ── Photo: payment screenshot ─────────────────────────────────────────────
  if (message("photo")(ctx as Parameters<typeof message>[0] extends "photo" ? typeof ctx : never)) {
    if (state?.step === "post_payment") {
      const photoMsg = msg as typeof msg & { photo: Array<{ file_id: string }> };
      const photos = photoMsg.photo;
      const fileId = photos[photos.length - 1]?.file_id;
      if (!fileId) return;

      const d = state.data;

      const [jobPost] = await db
        .insert(jobPostsTable)
        .values({
          userId: String(userId),
          userUsername: ctx.from.username ?? null,
          phone: d.phone ?? "",
          jobType: d.jobType ?? "",
          district: d.district ?? "",
          employerName: d.employerName ?? "",
          paymentScreenshotFileId: fileId,
          status: "pending",
        })
        .returning();

      states.delete(userId);

      await ctx.reply(
        "✅ *E'loningiz qabul qilindi!*\n\n" +
          "Admin chekni tekshirib, tez orada tasdiqlaydi.\n" +
          "Tasdiqlangandan so'ng sizga xabar beriladi.",
        { parse_mode: "Markdown", ...menuKeyboard }
      );

      const adminIds = await getAllAdminIds();
      const caption =
        `🆕 *Yangi ish e'loni — #${jobPost.id}*\n\n` +
        `🏢 Ism/Korxona: ${d.employerName}\n` +
        `📍 Tuman: ${d.district}\n` +
        `💼 Ish turi: ${d.jobType}\n` +
        `📞 Telefon: ${d.phone}\n` +
        `👤 Foydalanuvchi: @${ctx.from.username ?? userId}`;

      const approveRejectButtons = Markup.inlineKeyboard([
        [
          Markup.button.callback("✅ Tasdiqlash", `approve_${jobPost.id}`),
          Markup.button.callback("❌ Rad etish", `reject_${jobPost.id}`),
        ],
      ]);

      for (const adminId of adminIds) {
        try {
          await bot.telegram.sendPhoto(adminId, fileId, {
            caption,
            parse_mode: "Markdown",
            ...approveRejectButtons,
          });
        } catch (err) {
          logger.error({ err, adminId }, "Failed to notify admin");
        }
      }
      return;
    }
  }

  // ── Forwarded channel message → auto-cache as vacancy ────────────────────
  // Bot kanalda admin bo'lishi SHART EMAS — forward qilish kifoya
  if ("forward_origin" in msg) {
    const rawMsg = msg as unknown as Record<string, unknown>;
    const origin = rawMsg["forward_origin"] as Record<string, unknown> | undefined;
    if (origin && origin["type"] === "channel") {
      const chat = origin["chat"] as { id: number; title?: string } | undefined;
      const fwdChannelId = chat?.id ? String(chat.id) : "manual_forward";
      const fwdTitle = chat?.title ?? fwdChannelId;

      // When admin is in "add channel" mode — register channel AND cache text
      if (state?.step === "admin_add_channel") {
        await db
          .insert(channelsTable)
          .values({ channelId: fwdChannelId, channelTitle: fwdTitle })
          .onConflictDoNothing();
        states.delete(userId);
        await ctx.reply(
          `✅ <b>"${fwdTitle}"</b> kanali ro'yxatga olindi!\n\n` +
            `Kanal ID: <code>${fwdChannelId}</code>\n\n` +
            `Endi shu kanaldan xabarlarni menga forward qilib yuboring — bot ularni avtomatik saqlaydi.`,
          { parse_mode: "HTML", ...adminMenu }
        );
      }

      // Always cache the forwarded message text as vacancy
      const fwdText =
        ("text" in msg ? (msg as { text: string }).text : undefined) ??
        ("caption" in msg ? (msg as { caption?: string }).caption : undefined) ??
        "";

      if (fwdText.length >= 15 && !isJobSeeker(fwdText)) {
        const hash = hashText(fwdText);
        const inserted = await db
          .insert(vacancyCacheTable)
          .values({
            channelId: fwdChannelId,
            messageId: 0,
            text: fwdText,
            textHash: hash,
            isActive: true,
          })
          .onConflictDoNothing()
          .returning({ id: vacancyCacheTable.id });

        if (inserted.length > 0 && state?.step !== "admin_add_channel") {
          await ctx.reply("✅ E'lon saqlandi va qidiruv bazasiga qo'shildi!", menuKeyboard);
        }
        logger.info({ channelId: fwdChannelId }, "Vacancy cached from forward");
      } else if (state?.step !== "admin_add_channel") {
        // It's a job seeker post or too short — skip silently
      }

      return;
    }
  }

  // ── Text messages ─────────────────────────────────────────────────────────
  if (!("text" in msg)) return;
  const text = (msg as { text: string }).text;

  // Cancel
  if (text === "❌ Bekor qilish") {
    states.delete(userId);
    await ctx.reply("Bekor qilindi.", menuKeyboard);
    return;
  }

  // ── Admin: add channel (text fallback with @username or ID) ───────────────
  if (state?.step === "admin_add_channel") {
    const channelId = text.trim();
    if (channelId.startsWith("@") || channelId.startsWith("-100")) {
      await db
        .insert(channelsTable)
        .values({ channelId, channelTitle: channelId })
        .onConflictDoNothing();
      states.delete(userId);
      await ctx.reply(
        `✅ Kanal <code>${channelId}</code> ro'yxatga olindi!\n\n` +
          `Endi shu kanaldan ish e'lonlarini menga <b>forward</b> qiling — bot ularni saqlaydi.\n\n` +
          `Bot kanalda admin bo'lishi shart emas.`,
        { parse_mode: "HTML", ...adminMenu }
      );
    } else {
      await ctx.reply(
        "Kanaldan xabarni *forward* qiling yoki kanal @username / ID sini kiriting.\n\n" +
          "Misol: `@ish_uzbekiston` yoki `-1001234567890`\n\n" +
          "✅ Bot kanalda admin bo'lishi shart emas!",
        { parse_mode: "Markdown", ...cancelMenu }
      );
    }
    return;
  }

  // ── Admin buttons ─────────────────────────────────────────────────────────
  if (isAdm && !state) {
    if (text === "📢 Kanal qo'shish") {
      states.set(userId, { step: "admin_add_channel", data: {} });
      await ctx.reply(
        "📢 *Kanal qo'shish*\n\n" +
          "Kanaldan istalgan xabarni menga *forward* qiling — kanal ID avtomatik aniqlanadi.\n\n" +
          "Yoki kanal @username yoki ID sini yozing:\n" +
          "`@ish_toshkent` yoki `-1001234567890`\n\n" +
          "✅ *Bot kanalda admin bo'lishi shart emas!*\n" +
          "Kanalga a'zo bo'ling va xabarlarni forward qiling — bu kifoya.",
        { parse_mode: "Markdown", ...cancelMenu }
      );
      return;
    }

    if (text === "📋 Kutayotgan e'lonlar") {
      const pending = await db
        .select()
        .from(jobPostsTable)
        .where(eq(jobPostsTable.status, "pending"))
        .orderBy(desc(jobPostsTable.createdAt))
        .limit(10);

      if (pending.length === 0) {
        await ctx.reply("📋 Hozircha kutayotgan e'lonlar yo'q.", adminMenu);
        return;
      }

      await ctx.reply(`📋 *${pending.length} ta kutayotgan e'lon:*`, {
        parse_mode: "Markdown",
      });

      for (const post of pending) {
        const caption =
          `📝 *E'lon #${post.id}*\n\n` +
          `🏢 Ism/Korxona: ${post.employerName}\n` +
          `📍 Tuman: ${post.district}\n` +
          `💼 Ish turi: ${post.jobType}\n` +
          `📞 Telefon: ${post.phone}\n` +
          `👤 Foydalanuvchi: @${post.userUsername ?? post.userId}\n` +
          `🕐 Vaqt: ${post.createdAt.toLocaleString("uz-UZ")}`;

        const buttons = Markup.inlineKeyboard([
          [
            Markup.button.callback("✅ Tasdiqlash", `approve_${post.id}`),
            Markup.button.callback("❌ Rad etish", `reject_${post.id}`),
          ],
        ]);

        try {
          if (post.paymentScreenshotFileId) {
            await ctx.replyWithPhoto(post.paymentScreenshotFileId, {
              caption,
              parse_mode: "Markdown",
              ...buttons,
            });
          } else {
            await ctx.reply(caption, { parse_mode: "Markdown", ...buttons });
          }
        } catch (err) {
          logger.error({ err }, "Error sending pending post");
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      return;
    }
  }

  // ── Search ────────────────────────────────────────────────────────────────
  if (text === "🔍 Ish qidirish") {
    states.set(userId, { step: "searching", data: {} });
    await ctx.reply(
      "🔍 *Qaysi tumanda va qanday ish qidiryapsiz?*\n\n" +
        "Misol uchun:\n" +
        "• `yunusobod afitant`\n" +
        "• `chilonzor oshpaz`\n" +
        "• `mirzo ulugbek moyka`\n" +
        "• `yakkasaroy kassir`",
      { parse_mode: "Markdown", ...cancelMenu }
    );
    return;
  }

  if (state?.step === "searching") {
    states.delete(userId);

    if (text.trim().length < 2) {
      await ctx.reply("Iltimos, tuman va ish turini kiriting.", menuKeyboard);
      return;
    }

    await ctx.reply("🔍 Qidirilmoqda...");

    const conditions = buildSearchConditions(text);
    let results: { id: number; text: string; postedAt: Date }[] = [];

    if (conditions) {
      results = await db
        .select({
          id: vacancyCacheTable.id,
          text: vacancyCacheTable.text,
          postedAt: vacancyCacheTable.postedAt,
        })
        .from(vacancyCacheTable)
        .where(conditions)
        .orderBy(desc(vacancyCacheTable.postedAt))
        .limit(MAX_RESULTS);
    }

    if (results.length === 0) {
      await ctx.reply(
        "😔 Hech qanday e'lon topilmadi.\n\n" +
          "Maslahat:\n" +
          "• Boshqa kalit so'z bilan urinib ko'ring\n" +
          "• Tuman nomini to'liq yozing",
        menuKeyboard
      );
      return;
    }

    await ctx.reply(`✅ *${results.length} ta e'lon topildi:*`, {
      parse_mode: "Markdown",
    });

    for (const vacancy of results) {
      const cleaned = stripLinks(vacancy.text);
      if (!cleaned) continue;
      try {
        await ctx.reply(
          `━━━━━━━━━━━━━━\n${cleaned}`,
        );
        await new Promise((r) => setTimeout(r, 120));
      } catch {
        // skip overly long messages
      }
    }

    await ctx.reply("🔍 Yana qidirish uchun tugmani bosing.", menuKeyboard);
    return;
  }

  // ── Post job flow ─────────────────────────────────────────────────────────
  if (text === "📝 Ish e'lon berish") {
    states.set(userId, { step: "post_phone", data: {} });
    await ctx.reply(
      "📝 *Ish e'lon berish*\n\n" +
        `E'lon narxi: *${POST_PRICE}*\n\n` +
        "Bir necha savollarga javob bering.\n\n" +
        "📞 *1/4 — Telefon raqamingizni kiriting:*\n" +
        "_(Misol: +998901234567)_",
      { parse_mode: "Markdown", ...cancelMenu }
    );
    return;
  }

  if (state?.step === "post_phone") {
    states.set(userId, { step: "post_job_type", data: { phone: text } });
    await ctx.reply(
      "💼 *2/4 — Qanday ish o'rni kerak?*\n" +
        "_(Misol: oshpaz, afitant, kassir, moyka)_",
      { parse_mode: "Markdown", ...cancelMenu }
    );
    return;
  }

  if (state?.step === "post_job_type") {
    states.set(userId, {
      step: "post_district",
      data: { ...state.data, jobType: text },
    });
    await ctx.reply(
      "📍 *3/4 — Qaysi tumanda?*\n" +
        "_(Misol: Yunusobod, Chilonzor, Mirzo Ulug'bek)_",
      { parse_mode: "Markdown", ...cancelMenu }
    );
    return;
  }

  if (state?.step === "post_district") {
    states.set(userId, {
      step: "post_name",
      data: { ...state.data, district: text },
    });
    await ctx.reply(
      "🏢 *4/4 — Ismingiz yoki restoran/korxona nomingiz:*",
      { parse_mode: "Markdown", ...cancelMenu }
    );
    return;
  }

  if (state?.step === "post_name") {
    const d: Record<string, string> = { ...state.data, employerName: text };
    states.set(userId, { step: "post_payment", data: d });
    await ctx.reply(
      `✅ *Ma'lumotlar qabul qilindi!*\n\n` +
        `📞 Telefon: ${d.phone}\n` +
        `💼 Ish turi: ${d.jobType}\n` +
        `📍 Tuman: ${d.district}\n` +
        `🏢 Ism/Korxona: ${text}\n\n` +
        `━━━━━━━━━━━━━━\n` +
        `💳 *To'lov ma'lumotlari:*\n\n` +
        `Karta raqami:\n<code>${CARD_NUMBER}</code>\n\n` +
        `Karta egasi: ${CARD_OWNER}\n` +
        `Narxi: ${POST_PRICE}\n\n` +
        `━━━━━━━━━━━━━━\n` +
        `To'lovni amalga oshirgach, *to'lov screenshotini* (rasmini) shu yerga yuboring.\n` +
        `Admin tekshirib, e'loningizni tasdiqlaydi.`,
      { parse_mode: "HTML", ...cancelMenu }
    );
    return;
  }

  // ── Donate ────────────────────────────────────────────────────────────────
  if (text === "💝 Danat") {
    await ctx.reply(
      `💝 *Katta rahmat, saxiy inson!*\n\n` +
        `Sizning yordamingiz bu botni rivojlantirishga va ko'plab ish izlovchilarga foyda keltiradi.\n\n` +
        `━━━━━━━━━━━━━━\n` +
        `💳 *Karta raqami:*\n<code>${CARD_NUMBER}</code>\n\n` +
        `👤 *Karta egasi:*\n${CARD_OWNER}\n` +
        `━━━━━━━━━━━━━━\n\n` +
        `🙏 Chin dildan minnatdormiz!\n` +
        `Har bir tiyin botni yanada yaxshilashga xizmat qiladi.`,
      { parse_mode: "HTML", ...menuKeyboard }
    );
    return;
  }
});

// ─── Callback queries ─────────────────────────────────────────────────────────
bot.on("callback_query", async (ctx) => {
  if (!("data" in ctx.callbackQuery)) return;

  const data = ctx.callbackQuery.data;
  const userId = ctx.callbackQuery.from.id;
  const isAdm = await checkIsAdmin(userId);

  if (!isAdm) {
    await ctx.answerCbQuery("Sizda bu huquq yo'q.");
    return;
  }

  const approveMatch = /^approve_(\d+)$/.exec(data);
  const rejectMatch = /^reject_(\d+)$/.exec(data);

  if (approveMatch) {
    const postId = parseInt(approveMatch[1]);
    const [post] = await db
      .update(jobPostsTable)
      .set({ status: "approved", updatedAt: new Date() })
      .where(eq(jobPostsTable.id, postId))
      .returning();

    if (post) {
      const vacancyText =
        `✅ Ish o'rni mavjud!\n\n` +
        `🏢 ${post.employerName}\n` +
        `💼 ${post.jobType}\n` +
        `📍 ${post.district}\n` +
        `📞 ${post.phone}`;

      await db
        .insert(vacancyCacheTable)
        .values({
          channelId: "bot_manual",
          messageId: postId,
          text: vacancyText,
          textHash: hashText(vacancyText),
          isActive: true,
        })
        .onConflictDoNothing();

      try {
        await bot.telegram.sendMessage(
          post.userId,
          `🎉 *Tabriklaymiz!*\n\n` +
            `E'loningiz (#${post.id}) admin tomonidan tasdiqlandi!\n\n` +
            `💼 ${post.jobType} — ${post.district}\n\n` +
            `Endi foydalanuvchilar sizning e'loningizni topishi mumkin.`,
          { parse_mode: "Markdown" }
        );
      } catch (err) {
        logger.error({ err }, "Failed to notify user about approval");
      }

      await ctx.answerCbQuery("✅ E'lon tasdiqlandi!");
      try {
        const oldCaption =
          "caption" in (ctx.callbackQuery.message ?? {})
            ? (ctx.callbackQuery.message as { caption?: string }).caption ?? ""
            : "";
        await ctx.editMessageCaption(`${oldCaption}\n\n✅ TASDIQLANDI`, {
          parse_mode: "Markdown",
        });
      } catch {
        // message might not have caption
      }
    }
  }

  if (rejectMatch) {
    const postId = parseInt(rejectMatch[1]);
    const [post] = await db
      .update(jobPostsTable)
      .set({ status: "rejected", updatedAt: new Date() })
      .where(eq(jobPostsTable.id, postId))
      .returning();

    if (post) {
      try {
        await bot.telegram.sendMessage(
          post.userId,
          `😔 Kechirasiz, e'loningiz (#${post.id}) rad etildi.\n\n` +
            `Savol bo'lsa, admin bilan bog'laning.`
        );
      } catch (err) {
        logger.error({ err }, "Failed to notify user about rejection");
      }

      await ctx.answerCbQuery("❌ E'lon rad etildi.");
      try {
        const oldCaption =
          "caption" in (ctx.callbackQuery.message ?? {})
            ? (ctx.callbackQuery.message as { caption?: string }).caption ?? ""
            : "";
        await ctx.editMessageCaption(`${oldCaption}\n\n❌ RAD ETILDI`, {
          parse_mode: "Markdown",
        });
      } catch {
        // ignore
      }
    }
  }
});

// ─── Error handler ────────────────────────────────────────────────────────────
bot.catch((err: unknown, ctx: Context) => {
  logger.error({ err, updateType: ctx.updateType }, "Bot error");
});

// ─── Launch ───────────────────────────────────────────────────────────────────
export function startBot(): void {
  bot.launch();
  logger.info("Telegram bot started (long polling)");

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

export default bot;
