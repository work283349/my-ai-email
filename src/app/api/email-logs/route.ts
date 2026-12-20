// 引入 connection，確保這支 API 每次請求都即時執行（資料庫內容會變，不能預先產生）
import { connection } from "next/server";
// 引入 MongoDB 連線函式
import { connectToDatabase } from "@/lib/mongodb";
// 引入寄信紀錄的 mongoose model
import { EmailLog } from "@/models/EmailLog";

// 預設回傳幾筆紀錄
const DEFAULT_LIMIT = 30;
// 最多允許一次回傳幾筆，避免一次撈太多
const MAX_LIMIT = 100;

// GET /api/email-logs?limit=30：從 MongoDB 讀取寄信紀錄，最新的排最前面
export async function GET(request: Request) {
  // 確保每次請求都即時執行，不被預先快取
  await connection();
  // 解析網址，取得查詢參數
  const { searchParams } = new URL(request.url);
  // 讀取 limit 參數並轉成整數
  const requested = Number.parseInt(searchParams.get("limit") ?? "", 10);
  // limit 不合法時用預設值，合法時限制在 1 到 MAX_LIMIT 之間
  const limit = Number.isNaN(requested) ? DEFAULT_LIMIT : Math.min(Math.max(requested, 1), MAX_LIMIT);
  // 嘗試讀取資料庫
  try {
    // 連線到 MongoDB
    await connectToDatabase();
    // 查詢寄信紀錄
    const logs = await EmailLog.find()
      // 依建立時間由新到舊排序
      .sort({ createdAt: -1 })
      // 只取指定筆數
      .limit(limit)
      // 回傳純 JavaScript 物件（比 mongoose 文件更輕量）
      .lean();
    // 把每筆紀錄整理成前端好用的格式
    const items = logs.map((log) => ({
      // 把 MongoDB 的 _id 轉成字串 id
      id: String(log._id),
      // 寄件人
      from: log.from,
      // 收件人
      to: log.to,
      // 信件主旨
      subject: log.subject,
      // 寄送結果（sent / failed）
      status: log.status,
      // Resend 信件 id，沒有時為 null
      resendId: log.resendId ?? null,
      // 錯誤訊息，沒有時為 null
      error: log.error ?? null,
      // 晨報日期
      briefDate: log.briefDate,
      // 天氣資料
      weather: log.weather ?? null,
      // 股價資料
      stock: log.stock ?? null,
      // 新聞列表
      news: log.news ?? [],
      // AI 總結
      ai: log.ai ?? null,
      // 寄信（建立紀錄）的時間
      createdAt: log.createdAt,
      // 物件結束
    }));
    // 回傳紀錄列表
    return Response.json({ items });
    // 如果讀取資料庫失敗
  } catch (error) {
    // 在伺服器終端機印出錯誤
    console.error("讀取寄信紀錄失敗：", error);
    // 回傳 500 與錯誤訊息
    return Response.json(
      // 錯誤內容
      { error: error instanceof Error ? error.message : String(error) },
      // HTTP 狀態碼
      { status: 500 },
      // 參數結束
    );
    // try/catch 結束
  }
  // 函式結束
}
