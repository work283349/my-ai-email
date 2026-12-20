// 引入 Resend 官方 SDK，用來寄送 email
import { Resend } from "resend";
// 引入 MongoDB 連線函式
import { connectToDatabase } from "@/lib/mongodb";
// 引入寄信紀錄的 mongoose model
import { EmailLog } from "@/models/EmailLog";
// 引入 Node.js 內建的時間安全比較函式，避免用比對時間差猜出密鑰
import { timingSafeEqual } from "node:crypto";
// 引入 connection（確保每次請求都即時執行）與 after（回應送出後再執行背景工作）
import { after, connection } from "next/server";
// 引入共用的晨報產生函式與資料型別
import { getDailyBrief, type DailyBrief, type NewsItem, type Stock, type Weather } from "@/lib/daily-brief";

// 寄件人：寫死使用 Resend 的預設測試寄件人
const FROM = "每日晨報 <onboarding@resend.dev>";
// 收件人：寫死
const TO = "work283349@gmail.com";

// 跳脫 HTML 特殊字元，避免資料內容破壞信件排版或被插入惡意 HTML
function escapeHtml(value: unknown): string {
  // 先轉成字串，再依序替換特殊字元
  return String(value ?? "")
    // & 要最先處理，避免重複跳脫
    .replace(/&/g, "&amp;")
    // 小於符號
    .replace(/</g, "&lt;")
    // 大於符號
    .replace(/>/g, "&gt;")
    // 雙引號
    .replace(/"/g, "&quot;")
    // 單引號
    .replace(/'/g, "&#39;");
  // 函式結束
}

// 只允許 http/https 開頭的連結，其他一律改成 #，避免 javascript: 之類的連結
function safeUrl(url: string): string {
  // 是 http 或 https 開頭就跳脫後使用，否則回傳 #
  return /^https?:\/\//i.test(url) ? escapeHtml(url) : "#";
  // 函式結束
}

// 產生一個區塊的標題列 HTML
function sectionTitle(title: string): string {
  // 回傳區塊標題的表格列
  return `<tr><td style="padding:28px 32px 8px;font-size:13px;font-weight:bold;color:#71717a;letter-spacing:1px;">${escapeHtml(title)}</td></tr>`;
  // 函式結束
}

// 產生 AI 總結的小方塊 HTML（沒有總結時回傳空字串）
function aiBox(summary: string | undefined): string {
  // 沒有總結就不顯示
  if (!summary) return "";
  // 回傳淡紫色的 AI 總結方塊
  return `<tr><td style="padding:12px 32px 0;"><div style="background:#eef2ff;border-radius:8px;padding:12px 14px;font-size:14px;line-height:1.7;color:#312e81;"><strong>AI 總結：</strong>${escapeHtml(summary)}</div></td></tr>`;
  // 函式結束
}

// 產生「暫時無法取得資料」的提示列 HTML
function emptyRow(): string {
  // 回傳灰色的提示文字
  return `<tr><td style="padding:0 32px;font-size:14px;color:#71717a;">暫時無法取得資料</td></tr>`;
  // 函式結束
}

// 產生天氣區塊 HTML
function weatherHtml(weather: Weather | null, summary?: string): string {
  // 先放區塊標題
  let html = sectionTitle("今日天氣");
  // 沒有天氣資料就顯示提示
  if (!weather) return html + emptyRow() + aiBox(summary);
  // 加上城市、目前氣溫與天氣描述
  html += `<tr><td style="padding:0 32px;"><div style="font-size:13px;color:#71717a;">${escapeHtml(weather.city)}</div><div style="font-size:32px;font-weight:bold;color:#18181b;">${escapeHtml(weather.currentTemperature)}°C <span style="font-size:16px;font-weight:normal;">${escapeHtml(weather.description)}</span></div><div style="font-size:14px;color:#3f3f46;margin-top:4px;">最高 ${escapeHtml(weather.maxTemperature)}° ／ 最低 ${escapeHtml(weather.minTemperature)}° ／ 降雨機率 ${escapeHtml(weather.precipitationProbability)}%</div></td></tr>`;
  // 加上 AI 總結後回傳
  return html + aiBox(summary);
  // 函式結束
}

// 產生股價區塊 HTML
function stockHtml(stock: Stock | null, summary?: string): string {
  // 先放區塊標題
  let html = sectionTitle("台積電股價");
  // 沒有股價資料就顯示提示
  if (!stock) return html + emptyRow() + aiBox(summary);
  // 計算漲跌幅：漲跌 ÷ 前一日收盤價（今日收盤 - 漲跌）
  const percent = (stock.change / (stock.close - stock.change)) * 100;
  // 台股慣例：漲紅、跌綠、平盤灰
  const color = stock.change > 0 ? "#dc2626" : stock.change < 0 ? "#16a34a" : "#71717a";
  // 漲用 ▲、跌用 ▼、平盤不加符號
  const sign = stock.change > 0 ? "▲" : stock.change < 0 ? "▼" : "";
  // 加上代號日期、收盤價、漲跌，以及開高低與成交量
  html += `<tr><td style="padding:0 32px;"><div style="font-size:13px;color:#71717a;">${escapeHtml(stock.stockNo)} · ${escapeHtml(stock.tradeDate)} 收盤</div><div style="font-size:32px;font-weight:bold;color:#18181b;">${escapeHtml(stock.close.toLocaleString())} <span style="font-size:16px;color:${color};">${sign} ${escapeHtml(Math.abs(stock.change))} (${escapeHtml(Math.abs(percent).toFixed(2))}%)</span></div><div style="font-size:14px;color:#3f3f46;margin-top:4px;">開盤 ${escapeHtml(stock.open.toLocaleString())} ／ 最高 ${escapeHtml(stock.high.toLocaleString())} ／ 最低 ${escapeHtml(stock.low.toLocaleString())} ／ 成交量 ${escapeHtml(Math.round(stock.volume / 1000).toLocaleString())} 張</div></td></tr>`;
  // 加上 AI 總結後回傳
  return html + aiBox(summary);
  // 函式結束
}

// 產生新聞區塊 HTML
function newsHtml(news: NewsItem[] | null, summary?: string): string {
  // 先放區塊標題
  let html = sectionTitle("今日科技新聞");
  // 沒有新聞就顯示提示
  if (!news || news.length === 0) return html + emptyRow() + aiBox(summary);
  // 每則新聞產生一列：可點擊的標題、摘要、時間
  html += news
    // 把每則新聞轉成 HTML
    .map(
      // 單則新聞的 HTML
      (item) =>
        // 標題連結、摘要與發布時間
        `<tr><td style="padding:10px 32px;border-bottom:1px solid #f4f4f5;"><a href="${safeUrl(item.link)}" style="font-size:15px;font-weight:bold;color:#4f46e5;text-decoration:none;">${escapeHtml(item.title)}</a><div style="font-size:13px;line-height:1.6;color:#52525b;margin-top:4px;">${escapeHtml(item.description)}</div><div style="font-size:12px;color:#a1a1aa;margin-top:4px;">${escapeHtml(item.pubDate)}</div></td></tr>`,
      // map 結束
    )
    // 把所有列接成一個字串
    .join("");
  // 加上 AI 總結後回傳
  return html + aiBox(summary);
  // 函式結束
}

// 組出完整的 HTML 郵件（用表格排版、樣式寫在標籤內，各家信箱才會正確顯示）
function buildEmailHtml(brief: DailyBrief): string {
  // 鼓勵的話，AI 沒產生時用預設文字
  const encouragement = brief.ai?.encouragement ?? "AI 暫時無法產生鼓勵的話，但你今天也一定可以的！";
  // 回傳完整 HTML
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>每日晨報</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'PingFang TC','Microsoft JhengHei',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 0;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr><td style="padding:32px 32px 0;"><div style="font-size:13px;color:#71717a;">${escapeHtml(brief.date)}</div><div style="font-size:26px;font-weight:bold;color:#18181b;margin-top:4px;">每日晨報</div></td></tr>
<tr><td style="padding:20px 32px 0;"><div style="background:#6366f1;background-image:linear-gradient(135deg,#6366f1,#7c3aed);border-radius:12px;padding:20px 22px;color:#ffffff;"><div style="font-size:13px;color:#e0e7ff;">給你的一段話</div><div style="font-size:16px;line-height:1.8;margin-top:8px;">${escapeHtml(encouragement)}</div></div></td></tr>
${weatherHtml(brief.weather, brief.ai?.weatherSummary)}
${stockHtml(brief.stock, brief.ai?.stockSummary)}
${newsHtml(brief.news, brief.ai?.newsSummary)}
<tr><td style="padding:28px 32px 32px;font-size:12px;color:#a1a1aa;text-align:center;">這封信由 my-ai-email 自動產生</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  // 函式結束
}

// 組出純文字版本的信件內容（給不支援 HTML 的信箱，也有助於避免被當成垃圾信）
function buildEmailText(brief: DailyBrief): string {
  // 用陣列逐行收集文字
  const lines: string[] = [];
  // 標題與日期
  lines.push(`每日晨報 ${brief.date}`, "");
  // 鼓勵的話
  lines.push("【給你的一段話】", brief.ai?.encouragement ?? "AI 暫時無法產生鼓勵的話，但你今天也一定可以的！", "");
  // 天氣區塊標題
  lines.push("【今日天氣】");
  // 有天氣資料就列出，否則顯示提示
  lines.push(brief.weather ? `${brief.weather.city} ${brief.weather.currentTemperature}°C ${brief.weather.description}，最高 ${brief.weather.maxTemperature}° 最低 ${brief.weather.minTemperature}° 降雨機率 ${brief.weather.precipitationProbability}%` : "暫時無法取得資料");
  // 有天氣 AI 總結就附上
  if (brief.ai?.weatherSummary) lines.push(`AI 總結：${brief.ai.weatherSummary}`);
  // 股價區塊標題
  lines.push("", "【台積電股價】");
  // 有股價資料就列出，否則顯示提示
  lines.push(brief.stock ? `${brief.stock.tradeDate} 收盤 ${brief.stock.close}，漲跌 ${brief.stock.change}` : "暫時無法取得資料");
  // 有股價 AI 總結就附上
  if (brief.ai?.stockSummary) lines.push(`AI 總結：${brief.ai.stockSummary}`);
  // 新聞區塊標題
  lines.push("", "【今日科技新聞】");
  // 逐則列出新聞標題與連結
  for (const item of brief.news ?? []) lines.push(`- ${item.title}`, `  ${item.link}`);
  // 有新聞 AI 總結就附上
  if (brief.ai?.newsSummary) lines.push(`AI 總結：${brief.ai.newsSummary}`);
  // 用換行把所有行接起來
  return lines.join("\n");
  // 函式結束
}

// 驗證請求是否帶有正確的 CRON_SECRET（格式：Authorization: Bearer <CRON_SECRET>）
function isAuthorized(request: Request): boolean {
  // 讀取 .env.local 裡的 CRON_SECRET
  const secret = process.env.CRON_SECRET;
  // 伺服器沒設定密鑰時一律拒絕，避免變成誰都能寄
  if (!secret) return false;
  // 讀取請求的 Authorization 標頭，沒有就當成空字串
  const header = request.headers.get("authorization") ?? "";
  // 組出正確的標頭內容
  const expected = `Bearer ${secret}`;
  // 把兩邊轉成位元組
  const a = Buffer.from(header);
  // 正確值也轉成位元組
  const b = Buffer.from(expected);
  // 長度不同一定不相符；長度相同再用時間安全的方式比對
  return a.length === b.length && timingSafeEqual(a, b);
  // 函式結束
}

// 背景工作：產生晨報 → 寄信 → 存 MongoDB（在回應 cron-job.org 之後才執行）
async function sendDailyBriefEmail() {
  // 由伺服器自己產生今日晨報（排程呼叫時不會帶資料）
  const brief: DailyBrief = await getDailyBrief();
  // 信件主旨
  const subject = `每日晨報｜${brief.date}`;
  // 建立 Resend 客戶端，使用 .env.local 裡的 RESEND_API_KEY
  const resend = new Resend(process.env.RESEND_API_KEY);
  // 呼叫 Resend 寄信，SDK 會回傳 data 或 error
  const { data, error } = await resend.emails.send({
    // 寄件人（寫死）
    from: FROM,
    // 收件人（寫死）
    to: TO,
    // 信件主旨
    subject,
    // HTML 內容
    html: buildEmailHtml(brief),
    // 純文字內容
    text: buildEmailText(brief),
    // 參數結束
  });
  // 寄信失敗就在伺服器終端機印出錯誤
  if (error) console.error("寄信失敗：", error.message);
  // 晨報有資料來源失敗就印出警告
  if (brief.errors) console.warn("晨報部分資料取得失敗：", brief.errors);
  // 嘗試把這次寄信的資料存到 MongoDB（成功或失敗都存）
  try {
    // 連線到 MongoDB
    await connectToDatabase();
    // 新增一筆寄信紀錄
    const log = await EmailLog.create({
      // 寄件人
      from: FROM,
      // 收件人
      to: TO,
      // 信件主旨
      subject,
      // 寄送結果
      status: error ? "failed" : "sent",
      // Resend 信件 id（失敗時為 undefined）
      resendId: data?.id,
      // 錯誤訊息（成功時為 undefined）
      error: error?.message,
      // 晨報日期
      briefDate: brief.date,
      // 天氣資料
      weather: brief.weather,
      // 股價資料
      stock: brief.stock,
      // 新聞列表（null 時存成空陣列）
      news: brief.news ?? [],
      // AI 總結
      ai: brief.ai,
      // 紀錄內容結束
    });
    // 在伺服器終端機印出完成訊息與紀錄 id
    console.log(`晨報寄送流程完成：status=${error ? "failed" : "sent"} resendId=${data?.id ?? "-"} logId=${log._id}`);
    // 如果存 MongoDB 失敗
  } catch (saveError) {
    // 在伺服器終端機印出錯誤，方便除錯
    console.error("寄信紀錄存入 MongoDB 失敗：", saveError);
    // try/catch 結束
  }
  // 函式結束
}

// API 進入點：驗證密鑰後立刻回應，寄信工作交給背景執行
async function handleSendEmail(request: Request) {
  // 確保每次請求都即時執行，不被預先快取
  await connection();
  // 密鑰不對就回傳 401，不寄信
  if (!isAuthorized(request)) {
    // 回傳未授權錯誤
    return Response.json({ error: "未授權：缺少或錯誤的 CRON_SECRET" }, { status: 401 });
    // if 區塊結束
  }
  // 檢查是否有設定 Resend 的 API key
  if (!process.env.RESEND_API_KEY) {
    // 沒設定就回傳 500
    return Response.json({ error: "伺服器未設定 RESEND_API_KEY" }, { status: 500 });
    // if 區塊結束
  }
  // 用 after 安排背景工作：回應送出後才開始產生晨報與寄信，cron-job.org 不用等
  after(async () => {
    // 嘗試執行寄信流程
    try {
      // 產生晨報、寄信、存 MongoDB
      await sendDailyBriefEmail();
      // 如果過程中發生沒預期到的錯誤
    } catch (error) {
      // 在伺服器終端機印出錯誤（背景工作的錯誤不會回傳給 cron-job.org）
      console.error("背景寄信流程發生錯誤：", error);
      // try/catch 結束
    }
    // after 結束
  });
  // 立刻回傳 202（已受理），告訴 cron-job.org 工作已開始在背景處理
  return Response.json({ status: "accepted", message: "已開始在背景產生晨報並寄信" }, { status: 202 });
  // 函式結束
}

// 背景工作最長可執行的秒數（部署平台支援時生效，例如 Vercel）
export const maxDuration = 60;

// GET /api/send-email：給 cron-job.org 排程呼叫（需帶 CRON_SECRET）
export const GET = handleSendEmail;
// POST /api/send-email：也接受 POST，方便排程服務或手動測試（需帶 CRON_SECRET）
export const POST = handleSendEmail;
