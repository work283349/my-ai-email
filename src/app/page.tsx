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

// 一筆寄信紀錄（/api/email-logs 回傳的格式）
type EmailLogItem = {
  id: string;
  from: string;
  to: string;
  subject: string;
  status: "sent" | "failed";
  resendId: string | null;
  error: string | null;
  briefDate: string;
  weather: Weather | null;
  stock: Stock | null;
  news: NewsItem[];
  ai: AiResult | null;
  createdAt: string;
};

// 把 ISO 時間轉成台灣時間顯示，例如 12/20 14:30
function formatTime(iso: string) {
  return new Date(iso).toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// 打 /api/email-logs，成功回傳紀錄陣列，失敗回傳 Error（不會丟出例外）
async function requestLogs(): Promise<EmailLogItem[] | Error> {
  try {
    const res = await fetch("/api/email-logs", { cache: "no-store" });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? `API 回應錯誤：${res.status}`);
    return body.items as EmailLogItem[];
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

export default function Home() {
  // 從資料庫讀到的寄信紀錄
  const [logs, setLogs] = useState<EmailLogItem[] | null>(null);
  // 目前選中的紀錄 id（null 代表預設選最新一筆）
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 是否正在載入
  const [loading, setLoading] = useState(true);
  // API 打不到時的錯誤訊息
  const [fetchError, setFetchError] = useState<string | null>(null);

  // 拿到 API 結果（或錯誤）後更新狀態
  const applyResult = useCallback((result: EmailLogItem[] | Error) => {
    if (result instanceof Error) {
      setFetchError(result.message);
    } else {
      setLogs(result);
      setFetchError(null);
    }
    setLoading(false);
  }, []);

  // 按下「重新整理」：先切成載入中，再重新抓
  const reload = () => {
    setLoading(true);
    requestLogs().then(applyResult);
  };

  // 頁面載入時自動抓一次（loading 初始值已經是 true）
  useEffect(() => {
    // 元件卸載後就不再更新狀態
    let active = true;
    requestLogs().then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [applyResult]);

  // 目前要顯示的紀錄：選中的那筆，找不到就用最新一筆
  const selected = logs?.find((log) => log.id === selectedId) ?? logs?.[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:py-14">
      {/* 標題列 */}
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-zinc-500">
            {logs ? `共 ${logs.length} 筆寄信紀錄` : "寄信紀錄"}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">每日晨報</h1>
        </div>
        <button
          onClick={reload}
          disabled={loading}
          className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          {loading ? "載入中…" : "重新整理"}
        </button>
      </header>

      {/* API 失敗 */}
      {fetchError && (
        <div className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          無法取得寄信紀錄：{fetchError}
        </div>
      )}

      {/* 第一次載入時的骨架畫面 */}
      {loading && !logs && <LoadingSkeleton />}

      {/* 資料庫還沒有任何紀錄 */}
      {logs && logs.length === 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700">
          還沒有寄信紀錄，排程寄出第一封晨報後就會出現在這裡。
        </div>
      )}

      {logs && logs.length > 0 && selected && (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {/* 寄信紀錄列表 */}
          <section className="rounded-2xl border border-zinc-200 p-2 dark:border-zinc-800">
            <h2 className="px-4 pt-3 pb-2 text-sm font-semibold text-zinc-500">寄信紀錄</h2>
            <ul className="max-h-64 overflow-y-auto">
              {logs.map((log) => {
                const isSelected = log.id === selected.id;
                return (
                  <li key={log.id}>
                    <button
                      onClick={() => setSelectedId(log.id)}
                      aria-current={isSelected}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm transition ${
                        isSelected
                          ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200"
                          : "hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{log.subject}</span>
                        <span className="block text-xs text-zinc-500">
                          寄出時間 {formatTime(log.createdAt)} · {log.to}
                        </span>
                      </span>
                      <StatusBadge status={log.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 選中紀錄的標題 */}
          <div>
            <p className="text-sm text-zinc-500">
              {selected.briefDate} 的晨報 · 寄出時間 {formatTime(selected.createdAt)}
            </p>
          </div>

          {/* 寄送失敗的原因 */}
          {selected.status === "failed" && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              這封信寄送失敗：{selected.error ?? "未知原因"}
            </div>
          )}

          {/* AI 鼓勵的話 */}
          <section className="rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 p-6 text-white shadow-sm">
            <h2 className="text-sm font-medium text-indigo-100">給你的一段話</h2>
            <p className="mt-3 text-lg leading-relaxed">
              {selected.ai?.encouragement ?? "AI 暫時無法產生鼓勵的話，但你今天也一定可以的！"}
            </p>
          </section>

          <div className="grid gap-6 sm:grid-cols-2">
            {/* 天氣 */}
            <Card title="當日天氣" aiSummary={selected.ai?.weatherSummary}>
              {selected.weather ? (
                <>
                  <p className="text-sm text-zinc-500">{selected.weather.city}</p>
                  <p className="mt-1 text-4xl font-semibold">
                    {selected.weather.currentTemperature}°C
                  </p>
                  <p className="mt-1 font-medium">{selected.weather.description}</p>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <Stat label="最高" value={`${selected.weather.maxTemperature}°`} />
                    <Stat label="最低" value={`${selected.weather.minTemperature}°`} />
                    <Stat label="降雨" value={`${selected.weather.precipitationProbability}%`} />
                  </dl>
                </>
              ) : (
                <Empty />
              )}
            </Card>

            {/* 台積電股價 */}
            <Card title="台積電股價" aiSummary={selected.ai?.stockSummary}>
              {selected.stock ? (
                <>
                  <p className="text-sm text-zinc-500">
                    {selected.stock.stockNo} · {selected.stock.tradeDate} 收盤
                  </p>
                  <div className="mt-1 flex items-baseline gap-3">
                    <p className="text-4xl font-semibold">
                      {selected.stock.close.toLocaleString()}
                    </p>
                    <StockChange change={selected.stock.change} close={selected.stock.close} />
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <Stat label="開盤" value={selected.stock.open.toLocaleString()} />
                    <Stat label="最高" value={selected.stock.high.toLocaleString()} />
                    <Stat label="最低" value={selected.stock.low.toLocaleString()} />
                  </dl>
                  <p className="mt-3 text-xs text-zinc-500">
                    成交量 {Math.round(selected.stock.volume / 1000).toLocaleString()} 張
                  </p>
                </>
              ) : (
                <Empty />
              )}
            </Card>
          </div>

          {/* 科技新聞 */}
          <Card title="當日科技新聞" aiSummary={selected.ai?.newsSummary}>
            {selected.news.length > 0 ? (
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {selected.news.map((item) => (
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

// 寄送狀態標籤
function StatusBadge({ status }: { status: "sent" | "failed" }) {
  return status === "sent" ? (
    <span className="shrink-0 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
      已寄出
    </span>
  ) : (
    <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
      寄送失敗
    </span>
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
