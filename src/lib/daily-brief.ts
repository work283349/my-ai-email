// 引入 OpenAI 官方 SDK，用來呼叫 AI 模型
import OpenAI from "openai";

// 設定要查天氣的城市名稱（顯示用）
const CITY_NAME = "台北";
// 設定台北的緯度
const LATITUDE = 25.033;
// 設定台北的經度
const LONGITUDE = 121.565;
// 設定台積電的股票代號
const STOCK_NO = "2330";
// 設定科技新聞的 RSS 來源（iThome 最新新聞）
const NEWS_RSS_URL = "https://www.ithome.com.tw/rss";
// 設定最多抓幾則新聞
const NEWS_LIMIT = 5;
// 設定使用的 OpenAI 模型，可用環境變數 OPENAI_MODEL 覆蓋
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-6.2-sol";

// WMO 天氣代碼對應的中文描述表
const WEATHER_CODE_MAP: Record<number, string> = {
  // 代碼 0：晴天
  0: "晴天",
  // 代碼 1：大致晴朗
  1: "大致晴朗",
  // 代碼 2：局部多雲
  2: "局部多雲",
  // 代碼 3：陰天
  3: "陰天",
  // 代碼 45：有霧
  45: "有霧",
  // 代碼 48：霧淞
  48: "霧淞",
  // 代碼 51：輕微毛毛雨
  51: "輕微毛毛雨",
  // 代碼 53：毛毛雨
  53: "毛毛雨",
  // 代碼 55：濃密毛毛雨
  55: "濃密毛毛雨",
  // 代碼 61：小雨
  61: "小雨",
  // 代碼 63：中雨
  63: "中雨",
  // 代碼 65：大雨
  65: "大雨",
  // 代碼 80：短暫陣雨
  80: "短暫陣雨",
  // 代碼 81：陣雨
  81: "陣雨",
  // 代碼 82：強烈陣雨
  82: "強烈陣雨",
  // 代碼 95：雷雨
  95: "雷雨",
  // 代碼 96：雷雨伴隨小冰雹
  96: "雷雨伴隨小冰雹",
  // 代碼 99：雷雨伴隨大冰雹
  99: "雷雨伴隨大冰雹",
  // 物件結束
};

// 取得台灣時區的日期字串（格式 YYYY-MM-DD）
function getTaiwanDate(date: Date = new Date()): string {
  // 用瑞典語系格式化，剛好會輸出 YYYY-MM-DD，並指定台北時區
  return date.toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });
  // 函式結束
}

// 抓取今天的天氣（使用免 token 的 Open-Meteo API）
async function fetchWeather() {
  // 組合 Open-Meteo 的請求網址，帶入經緯度、要的欄位與台北時區
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Asia%2FTaipei&forecast_days=1`;
  // 發送請求，並設定 10 秒逾時
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  // 如果回應不是 2xx，就丟出錯誤
  if (!res.ok) throw new Error(`天氣 API 回應錯誤：${res.status}`);
  // 把回應解析成 JSON
  const data = await res.json();
  // 回傳整理過的天氣資料
  return {
    // 城市名稱
    city: CITY_NAME,
    // 今天的日期
    date: data.daily.time[0],
    // 目前氣溫
    currentTemperature: data.current.temperature_2m,
    // 今日最高溫
    maxTemperature: data.daily.temperature_2m_max[0],
    // 今日最低溫
    minTemperature: data.daily.temperature_2m_min[0],
    // 今日最高降雨機率（%）
    precipitationProbability: data.daily.precipitation_probability_max[0],
    // 今日天氣描述，查不到代碼時顯示「未知」
    description: WEATHER_CODE_MAP[data.daily.weather_code[0]] ?? "未知",
    // 回傳物件結束
  };
  // 函式結束
}

// 向證交所查詢某個月份的台積電每日成交資料
async function fetchTwseMonth(yyyymmdd: string): Promise<string[][]> {
  // 組合證交所公開 API 的網址（免 token），date 帶該月任一天即可
  const url = `https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=${yyyymmdd}&stockNo=${STOCK_NO}`;
  // 發送請求，並設定 10 秒逾時
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  // 如果回應不是 2xx，就丟出錯誤
  if (!res.ok) throw new Error(`證交所 API 回應錯誤：${res.status}`);
  // 把回應解析成 JSON
  const data = await res.json();
  // 如果狀態不是 OK（例如該月還沒有資料），回傳空陣列；否則回傳每日資料
  return data.stat === "OK" ? data.data : [];
  // 函式結束
}

// 把民國日期（例如 115/12/18）轉成西元日期（2026-12-18）
function rocToIso(rocDate: string): string {
  // 用斜線切開成年、月、日
  const [y, m, d] = rocDate.split("/");
  // 民國年加 1911 就是西元年，組回 YYYY-MM-DD
  return `${Number(y) + 1911}-${m}-${d}`;
  // 函式結束
}

// 把有千分位逗號的字串轉成數字（例如 "2,280.00" → 2280）
function toNumber(value: string): number {
  // 移除逗號與空白後轉成數字
  return Number(value.replace(/[,\s]/g, ""));
  // 函式結束
}

// 抓取台積電「昨天」的股價（今天以前最近一個交易日，遇到假日會往前找）
async function fetchTsmcStock() {
  // 取得台灣時區的今天日期
  const today = getTaiwanDate();
  // 把今天日期的橫線拿掉，變成證交所要的 YYYYMMDD 格式
  const thisMonthParam = today.replaceAll("-", "");
  // 先查這個月的資料
  let rows = await fetchTwseMonth(thisMonthParam);
  // 只保留日期早於今天的交易日
  let pastRows = rows.filter((row) => rocToIso(row[0]) < today);
  // 如果這個月還沒有比今天早的交易日（例如月初），就改查上個月
  if (pastRows.length === 0) {
    // 用今天日期建立一個日期物件（以台北中午避免時區跨日問題）
    const lastMonth = new Date(`${today}T12:00:00+08:00`);
    // 把日期設成這個月的第 0 天，也就是上個月的最後一天
    lastMonth.setDate(0);
    // 查上個月的資料
    rows = await fetchTwseMonth(getTaiwanDate(lastMonth).replaceAll("-", ""));
    // 上個月的資料一定都早於今天，全部保留
    pastRows = rows;
    // if 區塊結束
  }
  // 如果還是找不到資料，就丟出錯誤
  if (pastRows.length === 0) throw new Error("找不到台積電近期的交易資料");
  // 取最後一筆，也就是今天以前最近的一個交易日
  const last = pastRows[pastRows.length - 1];
  // 回傳整理過的股價資料
  return {
    // 股票代號
    stockNo: STOCK_NO,
    // 股票名稱
    name: "台積電",
    // 交易日期（西元）
    tradeDate: rocToIso(last[0]),
    // 開盤價
    open: toNumber(last[3]),
    // 最高價
    high: toNumber(last[4]),
    // 最低價
    low: toNumber(last[5]),
    // 收盤價
    close: toNumber(last[6]),
    // 漲跌價差（證交所用 X 表示除權息，這裡一併移除再轉數字）
    change: toNumber(last[7].replace("X", "")),
    // 成交股數
    volume: toNumber(last[1]),
    // 回傳物件結束
  };
  // 函式結束
}

// 從一段 XML 中取出指定標籤的文字內容
function getTag(xml: string, tag: string): string {
  // 用正規表達式找出 <tag>內容</tag>
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  // 找不到就回傳空字串
  if (!match) return "";
  // 移除 CDATA 包裝、HTML 標籤，並去掉頭尾空白
  return match[1]
    // 移除 <![CDATA[ 和 ]]>
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    // 移除 HTML 標籤
    .replace(/<[^>]+>/g, "")
    // 去掉頭尾空白
    .trim();
  // 函式結束
}

// 用 RSS 抓取今天的科技新聞
async function fetchTechNews() {
  // 發送請求到 RSS 網址，並設定 10 秒逾時
  const res = await fetch(NEWS_RSS_URL, { signal: AbortSignal.timeout(10_000) });
  // 如果回應不是 2xx，就丟出錯誤
  if (!res.ok) throw new Error(`RSS 回應錯誤：${res.status}`);
  // 把回應讀成文字（XML）
  const xml = await res.text();
  // 找出所有 <item>...</item> 區塊，每一個就是一則新聞
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  // 把每個 item 轉成新聞物件
  const news = items.map((item) => ({
    // 新聞標題
    title: getTag(item, "title"),
    // 新聞連結
    link: getTag(item, "link"),
    // 新聞摘要
    description: getTag(item, "description"),
    // 發布時間
    pubDate: getTag(item, "pubDate"),
    // 物件結束
  }));
  // 只取前幾則最新的新聞
  return news.slice(0, NEWS_LIMIT);
  // 函式結束
}

// AI 總結的型別
export type AiResult = {
  // 天氣總結
  weatherSummary: string;
  // 股價總結
  stockSummary: string;
  // 新聞總結
  newsSummary: string;
  // 鼓勵的話
  encouragement: string;
  // 型別結束
};

// 定義 OpenAI 要回傳的 JSON 結構（Structured Outputs）
const AI_SCHEMA = {
  // 最外層是物件
  type: "object",
  // 定義各個欄位
  properties: {
    // 天氣總結
    weatherSummary: { type: "string" },
    // 股價總結
    stockSummary: { type: "string" },
    // 新聞總結
    newsSummary: { type: "string" },
    // 鼓勵的話
    encouragement: { type: "string" },
    // properties 結束
  },
  // 所有欄位都必填
  required: ["weatherSummary", "stockSummary", "newsSummary", "encouragement"],
  // 不允許多出其他欄位
  additionalProperties: false,
  // schema 結束
};

// 把天氣、股價、新聞交給 OpenAI 統整，並產生鼓勵的話
async function summarizeWithOpenAI(info: {
  // 天氣資料（可能為 null）
  weather: unknown;
  // 股價資料（可能為 null）
  stock: unknown;
  // 新聞資料（可能為 null）
  news: unknown;
  // 參數型別結束
}) {
  // 建立 OpenAI 客戶端，會自動讀取 .env.local 裡的 OPENAI_API_KEY
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  // 呼叫 Responses API
  const response = await client.responses.create({
    // 使用的模型
    model: OPENAI_MODEL,
    // 系統指示：告訴 AI 它的角色與輸出要求
    instructions:
      // 指示內容第一段：角色與語言
      "你是一位溫暖的晨間助理，請用繁體中文回覆。" +
      // 指示內容第二段：各欄位要寫什麼
      "根據提供的天氣、台積電股價、科技新聞資料，分別寫出簡短總結（各 1～3 句），" +
      // 指示內容第三段：鼓勵的話要結合資訊
      "最後寫一段結合以上資訊、真誠又具體的鼓勵的話（2～4 句）。若某項資料是 null，請在該總結說明暫時取得不到。",
    // 把資料轉成 JSON 字串交給 AI
    input: JSON.stringify(info),
    // 要求 AI 依照我們定義的 JSON schema 回傳
    text: {
      // 輸出格式設定
      format: {
        // 使用 Structured Outputs
        type: "json_schema",
        // schema 名稱
        name: "daily_brief",
        // 嚴格遵守 schema
        strict: true,
        // 帶入上面定義的 schema
        schema: AI_SCHEMA,
        // format 結束
      },
      // text 結束
    },
    // 參數結束
  });
  // 把 AI 回傳的 JSON 文字解析成物件並回傳
  return JSON.parse(response.output_text) as AiResult;
  // 函式結束
}

// 把錯誤物件轉成可讀的訊息字串
function errorMessage(reason: unknown): string {
  // 如果是 Error 物件就取 message，否則轉成字串
  return reason instanceof Error ? reason.message : String(reason);
  // 函式結束
}

// 產生今日晨報：抓天氣、台積電股價、科技新聞，再交給 OpenAI 統整（給 /api/daily-brief 與 /api/send-email 共用）
export async function getDailyBrief() {
  // 同時抓天氣、股價、新聞，其中一個失敗不影響其他
  const [weatherResult, stockResult, newsResult] = await Promise.allSettled([
    // 抓天氣
    fetchWeather(),
    // 抓台積電股價
    fetchTsmcStock(),
    // 抓科技新聞
    fetchTechNews(),
    // 陣列結束
  ]);
  // 天氣成功就取值，失敗就是 null
  const weather = weatherResult.status === "fulfilled" ? weatherResult.value : null;
  // 股價成功就取值，失敗就是 null
  const stock = stockResult.status === "fulfilled" ? stockResult.value : null;
  // 新聞成功就取值，失敗就是 null
  const news = newsResult.status === "fulfilled" ? newsResult.value : null;
  // 收集各來源的錯誤訊息
  const errors: Record<string, string> = {};
  // 天氣失敗就記錄錯誤
  if (weatherResult.status === "rejected") errors.weather = errorMessage(weatherResult.reason);
  // 股價失敗就記錄錯誤
  if (stockResult.status === "rejected") errors.stock = errorMessage(stockResult.reason);
  // 新聞失敗就記錄錯誤
  if (newsResult.status === "rejected") errors.news = errorMessage(newsResult.reason);
  // 先宣告 AI 結果，預設為 null
  let ai: AiResult | null = null;
  // 嘗試呼叫 OpenAI
  try {
    // 把三份資料交給 OpenAI 統整
    ai = await summarizeWithOpenAI({ weather, stock, news });
    // 如果 OpenAI 失敗
  } catch (error) {
    // 記錄 OpenAI 的錯誤訊息
    errors.openai = errorMessage(error);
    // try/catch 結束
  }
  // 回傳整份晨報
  return {
    // 今天的日期（台灣時區）
    date: getTaiwanDate(),
    // 天氣原始資料
    weather,
    // 台積電股價原始資料
    stock,
    // 科技新聞列表
    news,
    // OpenAI 產生的總結與鼓勵的話
    ai,
    // 有錯誤才附上 errors 欄位
    ...(Object.keys(errors).length > 0 && { errors }),
    // 回傳物件結束
  };
  // 函式結束
}

// 從回傳值推導出各項資料的型別，給其他檔案使用
// 整份晨報的型別
export type DailyBrief = Awaited<ReturnType<typeof getDailyBrief>>;
// 天氣資料的型別
export type Weather = NonNullable<DailyBrief["weather"]>;
// 股價資料的型別
export type Stock = NonNullable<DailyBrief["stock"]>;
// 單則新聞的型別
export type NewsItem = NonNullable<DailyBrief["news"]>[number];
