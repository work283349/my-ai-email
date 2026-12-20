// 引入 connection，用來告訴 Next.js 這支 API 必須在每次請求時執行（不要在 build 時預先產生）
import { connection } from "next/server";
// 引入共用的晨報產生函式
import { getDailyBrief } from "@/lib/daily-brief";

// GET /api/daily-brief：回傳今日天氣、台積電昨日股價、科技新聞與 AI 鼓勵的話
export async function GET() {
  // 確保每次請求都即時執行，不被預先快取
  await connection();
  // 產生晨報並以 JSON 回傳
  return Response.json(await getDailyBrief());
  // 函式結束
}
