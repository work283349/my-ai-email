// 引入 mongoose 的 Schema、model、models 與型別工具
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

// 天氣資料的子結構（_id: false 表示不需要自己的 id）
const WeatherSchema = new Schema(
  // 欄位定義
  {
    // 城市名稱
    city: String,
    // 日期
    date: String,
    // 目前氣溫
    currentTemperature: Number,
    // 今日最高溫
    maxTemperature: Number,
    // 今日最低溫
    minTemperature: Number,
    // 降雨機率
    precipitationProbability: Number,
    // 天氣描述
    description: String,
    // 欄位定義結束
  },
  // 不產生子文件 _id
  { _id: false },
  // Schema 結束
);

// 股價資料的子結構
const StockSchema = new Schema(
  // 欄位定義
  {
    // 股票代號
    stockNo: String,
    // 股票名稱
    name: String,
    // 交易日期
    tradeDate: String,
    // 開盤價
    open: Number,
    // 最高價
    high: Number,
    // 最低價
    low: Number,
    // 收盤價
    close: Number,
    // 漲跌價差
    change: Number,
    // 成交股數
    volume: Number,
    // 欄位定義結束
  },
  // 不產生子文件 _id
  { _id: false },
  // Schema 結束
);

// 單則新聞的子結構
const NewsSchema = new Schema(
  // 欄位定義
  {
    // 新聞標題
    title: String,
    // 新聞連結
    link: String,
    // 新聞摘要
    description: String,
    // 發布時間
    pubDate: String,
    // 欄位定義結束
  },
  // 不產生子文件 _id
  { _id: false },
  // Schema 結束
);

// AI 總結的子結構
const AiSchema = new Schema(
  // 欄位定義
  {
    // 天氣總結
    weatherSummary: String,
    // 股價總結
    stockSummary: String,
    // 新聞總結
    newsSummary: String,
    // 鼓勵的話
    encouragement: String,
    // 欄位定義結束
  },
  // 不產生子文件 _id
  { _id: false },
  // Schema 結束
);

// 寄信紀錄的主結構：每寄一次信存一筆
const EmailLogSchema = new Schema(
  // 欄位定義
  {
    // 寄件人
    from: { type: String, required: true },
    // 收件人
    to: { type: String, required: true },
    // 信件主旨
    subject: { type: String, required: true },
    // 寄送結果：sent 成功、failed 失敗
    status: { type: String, enum: ["sent", "failed"], required: true },
    // Resend 回傳的信件 id（成功時才有）
    resendId: String,
    // 寄送失敗的錯誤訊息（失敗時才有）
    error: String,
    // 晨報日期
    briefDate: { type: String, required: true },
    // 天氣資料
    weather: { type: WeatherSchema, default: null },
    // 股價資料
    stock: { type: StockSchema, default: null },
    // 新聞列表
    news: { type: [NewsSchema], default: [] },
    // AI 總結
    ai: { type: AiSchema, default: null },
    // 欄位定義結束
  },
  // 自動加上 createdAt 與 updatedAt 時間欄位
  { timestamps: true },
  // Schema 結束
);

// 從 Schema 推導出 TypeScript 型別
export type EmailLogDoc = InferSchemaType<typeof EmailLogSchema>;

// 匯出 model；開發模式熱更新時若已存在就沿用，避免重複定義的錯誤（集合名稱會是 emaillogs）
export const EmailLog =
  // 已經註冊過就取出來用
  (models.EmailLog as Model<EmailLogDoc> | undefined) ??
  // 否則建立新的 model
  model<EmailLogDoc>("EmailLog", EmailLogSchema);
