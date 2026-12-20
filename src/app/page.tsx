// 這個頁面要在瀏覽器端打 API、管理載入狀態，所以是客戶端元件
"use client";

import { useCallback, useEffect, useState } from "react";

// API 回傳的資料型別
type Weather = {
  city: string;
  date: string;
  currentTemperature: number;
  maxTemperature: number;
  minTemperature: number;
  precipitationProbability: number;
  description: string;
};

type Stock = {
  stockNo: string;
  name: string;
  tradeDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  change: number;
  volume: number;
};

type NewsItem = {
  title: string;
  link: string;
  description: string;
  pubDate: string;
};

type AiResult = {
  weatherSummary: string;
  stockSummary: string;
  newsSummary: string;
  encouragement: string;
};

type DailyBrief = {
  date: string;
  weather: Weather | null;
  stock: Stock | null;
  news: NewsItem[] | null;
  ai: AiResult | null;
  errors?: Record<string, string>;
};

// 錯誤欄位對應的中文名稱
const ERROR_LABELS: Record<string, string> = {
  weather: "天氣",
  stock: "股價",
  news: "新聞",
  openai: "AI 總結",
};

// 打 /api/daily-brief，成功回傳資料，失敗回傳 Error（不會丟出例外）
async function requestBrief(): Promise<DailyBrief | Error> {
  try {
    const res = await fetch("/api/daily-brief", { cache: "no-store" });
    if (!res.ok) throw new Error(`API 回應錯誤：${res.status}`);
    return (await res.json()) as DailyBrief;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

export default function Home() {
  // API 回傳的資料
  const [data, setData] = useState<DailyBrief | null>(null);
  // 是否正在載入
  const [loading, setLoading] = useState(true);
  // 整支 API 打不到時的錯誤訊息
  const [fetchError, setFetchError] = useState<string | null>(null);

  // 拿到 API 結果（或錯誤）後更新狀態
  const applyResult = useCallback((result: DailyBrief | Error) => {
    if (result instanceof Error) {
      setFetchError(result.message);
    } else {
      setData(result);
      setFetchError(null);
    }
    setLoading(false);
  }, []);

  // 按下「重新整理」：先切成載入中，再重新抓
  const loadBrief = () => {
    setLoading(true);
    requestBrief().then(applyResult);
  };

  // 頁面載入時自動抓一次（loading 初始值已經是 true）
  useEffect(() => {
    // 元件卸載後就不再更新狀態
    let active = true;
    requestBrief().then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [applyResult]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:py-14">
      {/* 標題列 */}
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-zinc-500">{data?.date ?? "今天"}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">每日晨報</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={loadBrief}
            disabled={loading}
            className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            {loading ? "載入中…" : "重新整理"}
          </button>
        </div>
      </header>

      {/* 整支 API 失敗 */}
      {fetchError && (
        <div className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          無法取得資料：{fetchError}
        </div>
      )}

      {/* 第一次載入時的骨架畫面 */}
      {loading && !data && <LoadingSkeleton />}

      {data && (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {/* 部分來源失敗的提示 */}
          {data.errors && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              <p className="font-medium">部分資料暫時無法取得</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {Object.entries(data.errors).map(([key, message]) => (
                  <li key={key}>
                    {ERROR_LABELS[key] ?? key}：{message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* AI 鼓勵的話 */}
          <section className="rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 p-6 text-white shadow-sm">
            <h2 className="text-sm font-medium text-indigo-100">給你的一段話</h2>
            <p className="mt-3 text-lg leading-relaxed">
              {data.ai?.encouragement ?? "AI 暫時無法產生鼓勵的話，但你今天也一定可以的！"}
            </p>
          </section>

          <div className="grid gap-6 sm:grid-cols-2">
            {/* 天氣 */}
            <Card title="今日天氣" aiSummary={data.ai?.weatherSummary}>
              {data.weather ? (
                <>
                  <p className="text-sm text-zinc-500">{data.weather.city}</p>
                  <p className="mt-1 text-4xl font-semibold">
                    {data.weather.currentTemperature}°C
                  </p>
                  <p className="mt-1 font-medium">{data.weather.description}</p>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <Stat label="最高" value={`${data.weather.maxTemperature}°`} />
                    <Stat label="最低" value={`${data.weather.minTemperature}°`} />
                    <Stat label="降雨" value={`${data.weather.precipitationProbability}%`} />
                  </dl>
                </>
              ) : (
                <Empty />
              )}
            </Card>

            {/* 台積電股價 */}
            <Card title="台積電股價" aiSummary={data.ai?.stockSummary}>
              {data.stock ? (
                <>
                  <p className="text-sm text-zinc-500">
                    {data.stock.stockNo} · {data.stock.tradeDate} 收盤
                  </p>
                  <div className="mt-1 flex items-baseline gap-3">
                    <p className="text-4xl font-semibold">
                      {data.stock.close.toLocaleString()}
                    </p>
                    <StockChange change={data.stock.change} close={data.stock.close} />
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <Stat label="開盤" value={data.stock.open.toLocaleString()} />
                    <Stat label="最高" value={data.stock.high.toLocaleString()} />
                    <Stat label="最低" value={data.stock.low.toLocaleString()} />
                  </dl>
                  <p className="mt-3 text-xs text-zinc-500">
                    成交量 {Math.round(data.stock.volume / 1000).toLocaleString()} 張
                  </p>
                </>
              ) : (
                <Empty />
              )}
            </Card>
          </div>

          {/* 科技新聞 */}
          <Card title="今日科技新聞" aiSummary={data.ai?.newsSummary}>
            {data.news && data.news.length > 0 ? (
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data.news.map((item) => (
                  <li key={item.link} className="py-4 first:pt-0 last:pb-0">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                    >
                      {item.title}
                    </a>
                    <p className="mt-1 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
                      {item.description}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">{item.pubDate}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty />
            )}
          </Card>
        </div>
      )}
    </main>
  );
}

// 卡片外框，底部可顯示 AI 總結
function Card({
  title,
  aiSummary,
  children,
}: {
  title: string;
  aiSummary?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800">
      <h2 className="mb-4 text-sm font-semibold text-zinc-500">{title}</h2>
      <div className="flex-1">{children}</div>
      {aiSummary && (
        <p className="mt-5 rounded-lg bg-indigo-50 p-3 text-sm leading-relaxed text-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
          <span className="font-semibold">AI 總結：</span>
          {aiSummary}
        </p>
      )}
    </section>
  );
}

// 小型數據格
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

// 漲跌顯示（台股慣例：漲紅、跌綠）
function StockChange({ change, close }: { change: number; close: number }) {
  // 用前一日收盤價（今日收盤 - 漲跌）算漲跌幅
  const percent = (change / (close - change)) * 100;
  const color =
    change > 0 ? "text-red-600" : change < 0 ? "text-green-600" : "text-zinc-500";
  const sign = change > 0 ? "▲" : change < 0 ? "▼" : "";
  return (
    <p className={`font-medium ${color}`}>
      {sign} {Math.abs(change)} ({Math.abs(percent).toFixed(2)}%)
    </p>
  );
}

// 資料取不到時的佔位文字
function Empty() {
  return <p className="text-sm text-zinc-500">暫時無法取得資料</p>;
}

// 第一次載入的骨架畫面
function LoadingSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-label="載入中">
      <div className="h-32 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="h-56 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-56 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      </div>
      <div className="h-72 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
    </div>
  );
}
