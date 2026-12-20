// 引入 mongoose，用來連線 MongoDB
import mongoose from "mongoose";

// 定義連線快取的型別
type MongooseCache = {
  // 已建立好的連線
  conn: typeof mongoose | null;
  // 正在建立中的連線（Promise）
  promise: Promise<typeof mongoose> | null;
  // 型別結束
};

// 告訴 TypeScript 全域物件上會有 mongooseCache 這個屬性
declare global {
  // 使用 var 才能掛在 globalThis 上
  var mongooseCache: MongooseCache | undefined;
  // declare 結束
}

// 取出全域快取；開發模式熱更新時模組會重新載入，放在 globalThis 才不會一直開新連線
const cache: MongooseCache = globalThis.mongooseCache ?? { conn: null, promise: null };
// 把快取存回全域物件
globalThis.mongooseCache = cache;

// 連線到 MongoDB（重複呼叫會共用同一條連線）
export async function connectToDatabase() {
  // 已經連好就直接回傳
  if (cache.conn) return cache.conn;
  // 讀取 .env.local 裡的 MONGODB_URI
  const uri = process.env.MONGODB_URI;
  // 沒有設定就丟出錯誤
  if (!uri) throw new Error("伺服器未設定 MONGODB_URI");
  // 還沒有正在連線的 Promise，就建立一個
  if (!cache.promise) {
    // 開始連線；bufferCommands 關掉，連線失敗時操作會立刻報錯而不是一直等
    cache.promise = mongoose.connect(uri, { bufferCommands: false });
    // if 區塊結束
  }
  // 嘗試等待連線完成
  try {
    // 等待連線完成並存入快取
    cache.conn = await cache.promise;
    // 如果連線失敗
  } catch (error) {
    // 清掉失敗的 Promise，下次呼叫才會重新嘗試
    cache.promise = null;
    // 把錯誤往外丟
    throw error;
    // try/catch 結束
  }
  // 回傳連線
  return cache.conn;
  // 函式結束
}
