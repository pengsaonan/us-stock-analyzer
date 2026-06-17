'use client';

import { useState, useSyncExternalStore } from 'react';

interface StockConfig {
  symbol: string;
  name: string;
}

interface TechnicalIndicators {
  rsi: number;
  macd: { macd: number; signal: number; histogram: number };
  ma5: number;
  ma20: number;
  ma60: number;
  price: number;
  signal: string;
}

const defaultStocks: StockConfig[] = [
  { symbol: 'AAPL', name: '苹果' },
  { symbol: 'MSFT', name: '微软' },
  { symbol: 'GOOGL', name: '谷歌' },
  { symbol: 'AMZN', name: '亚马逊' },
  { symbol: 'TSLA', name: '特斯拉' },
];

const STORAGE_KEY = 'us-stock-analyzer-stocks';
const RECENT_STORAGE_KEY = 'us-stock-analyzer-recent-stocks';
const STORAGE_UPDATE_EVENT = 'us-stock-analyzer-storage-update';
const MAX_RECENT_STOCKS = 30;

const stockSuggestions: StockConfig[] = [
  { symbol: 'AAPL', name: 'Apple Inc' },
  { symbol: 'MSFT', name: 'Microsoft Corporation' },
  { symbol: 'GOOGL', name: 'Alphabet Inc' },
  { symbol: 'AMZN', name: 'Amazon.com Inc' },
  { symbol: 'TSLA', name: 'Tesla Inc' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation' },
  { symbol: 'META', name: 'Meta Platforms Inc' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust' },
  { symbol: 'QQQI', name: 'NEOS Nasdaq-100 High Income ETF' },
  { symbol: 'SMH', name: 'VanEck Semiconductor ETF' },
  { symbol: 'SPCX', name: 'Space Exploration Technologies Corp' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
  { symbol: 'VOO', name: 'Vanguard S&P 500 ETF' },
  { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF' },
  { symbol: 'IWM', name: 'iShares Russell 2000 ETF' },
  { symbol: 'DIA', name: 'SPDR Dow Jones Industrial Average ETF' },
  { symbol: 'XLK', name: 'Technology Select Sector SPDR Fund' },
  { symbol: 'XLF', name: 'Financial Select Sector SPDR Fund' },
  { symbol: 'XLE', name: 'Energy Select Sector SPDR Fund' },
  { symbol: 'TLT', name: 'iShares 20+ Year Treasury Bond ETF' },
  { symbol: 'GLD', name: 'SPDR Gold Trust' },
];

function normalizeSymbol(value: string) {
  return value.trim().toUpperCase();
}

function isStockConfig(value: unknown): value is StockConfig {
  if (!value || typeof value !== 'object') return false;

  const stock = value as Record<string, unknown>;
  return typeof stock.symbol === 'string' && typeof stock.name === 'string';
}

function dedupeStocks(items: StockConfig[]) {
  const seen = new Set<string>();

  return items.reduce<StockConfig[]>((result, item) => {
    const symbol = normalizeSymbol(item.symbol);
    const name = item.name.trim();

    if (!symbol || !name || seen.has(symbol)) return result;

    seen.add(symbol);
    result.push({ symbol, name });
    return result;
  }, []);
}

function loadStocksFromStorage(key: string) {
  if (typeof window === 'undefined') return null;

  try {
    const saved = window.localStorage.getItem(key);
    if (saved === null) return null;

    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return null;

    return dedupeStocks(parsed.filter(isStockConfig));
  } catch (error) {
    console.error('读取股票列表失败:', error);
    return null;
  }
}

function subscribeToStorageUpdates(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(STORAGE_UPDATE_EVENT, callback);

  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(STORAGE_UPDATE_EVENT, callback);
  };
}

let cachedStocksRaw: string | null = null;
let cachedStocksSnapshot = defaultStocks;
let cachedRecentRaw = '';
let cachedRecentSnapshot = defaultStocks;

function getSavedStocksSnapshot() {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === cachedStocksRaw) return cachedStocksSnapshot;

  cachedStocksRaw = saved;
  cachedStocksSnapshot = loadStocksFromStorage(STORAGE_KEY) ?? defaultStocks;
  return cachedStocksSnapshot;
}

function getSavedRecentStocksSnapshot() {
  const raw = `${window.localStorage.getItem(STORAGE_KEY) || ''}\n${window.localStorage.getItem(RECENT_STORAGE_KEY) || ''}`;
  if (raw === cachedRecentRaw) return cachedRecentSnapshot;

  const savedStocks = loadStocksFromStorage(STORAGE_KEY) ?? defaultStocks;
  const savedRecentStocks = loadStocksFromStorage(RECENT_STORAGE_KEY) ?? [];

  cachedRecentRaw = raw;
  cachedRecentSnapshot = dedupeStocks([...savedRecentStocks, ...savedStocks]).slice(-MAX_RECENT_STOCKS);
  return cachedRecentSnapshot;
}

function notifyStorageUpdate() {
  window.dispatchEvent(new Event(STORAGE_UPDATE_EVENT));
}

function saveStocksToStorage(stocks: StockConfig[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dedupeStocks(stocks)));
  notifyStorageUpdate();
}

function saveRecentStocksToStorage(stocks: StockConfig[]) {
  window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(dedupeStocks(stocks).slice(-MAX_RECENT_STOCKS)));
  notifyStorageUpdate();
}

export default function StockAnalyzer() {
  const savedStocks = useSyncExternalStore(
    subscribeToStorageUpdates,
    getSavedStocksSnapshot,
    () => defaultStocks
  );
  const savedRecentStocks = useSyncExternalStore(
    subscribeToStorageUpdates,
    getSavedRecentStocksSnapshot,
    () => defaultStocks
  );
  const [stockInput, setStockInput] = useState('');
  const [analysisData, setAnalysisData] = useState<Record<string, TechnicalIndicators>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [fetchingName, setFetchingName] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);

  const inputSymbol = normalizeSymbol(stockInput);
  const suggestionSource = dedupeStocks([...savedRecentStocks, ...stockSuggestions]);
  const suggestions = inputSymbol
    ? suggestionSource
        .filter((stock) => {
          const symbol = stock.symbol.toUpperCase();
          const name = stock.name.toUpperCase();
          return symbol.includes(inputSymbol) || name.includes(inputSymbol);
        })
        .slice(0, 6)
    : savedRecentStocks.slice(-6).reverse();

  const selectSuggestion = (stock: StockConfig) => {
    setStockInput(stock.symbol);
    setMessage(null);
    setIsInputFocused(false);
  };

  const addStock = async () => {
    if (!stockInput.trim()) {
      setMessage({ type: 'error', text: '请输入股票代码' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    const symbol = normalizeSymbol(stockInput);

    if (savedStocks.find(s => s.symbol === symbol)) {
      setMessage({ type: 'error', text: `股票 ${symbol} 已存在` });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    // 自动查询股票名称
    setFetchingName(true);
    try {
      const response = await fetch(`/api/stock-info?symbol=${encodeURIComponent(symbol)}`);
      const data = await response.json();

      if (!response.ok || data.error) {
        setMessage({ type: 'error', text: `查询失败: ${data.error}` });
        setTimeout(() => setMessage(null), 3000);
        return;
      }

      const newStock = { symbol: data.symbol, name: data.name };
      if (getSavedStocksSnapshot().find(s => s.symbol === newStock.symbol)) {
        setMessage({ type: 'error', text: `股票 ${newStock.symbol} 已存在` });
        setTimeout(() => setMessage(null), 3000);
        return;
      }

      const recentWithoutCurrent = (loadStocksFromStorage(RECENT_STORAGE_KEY) ?? [])
        .filter((stock) => stock.symbol !== newStock.symbol);

      saveStocksToStorage([...getSavedStocksSnapshot(), newStock]);
      saveRecentStocksToStorage([...recentWithoutCurrent, newStock]);
      setStockInput('');
      setMessage({ type: 'success', text: `成功添加 ${newStock.symbol} - ${newStock.name}` });
      setTimeout(() => setMessage(null), 3000);
    } catch (error) {
      console.error('查询股票信息失败:', error);
      setMessage({ type: 'error', text: '查询股票信息失败，请重试' });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setFetchingName(false);
    }
  };

  const removeStock = (symbol: string) => {
    saveStocksToStorage(savedStocks.filter(s => s.symbol !== symbol));
    setAnalysisData((currentData) => {
      const nextData = { ...currentData };
      delete nextData[symbol];
      return nextData;
    });
  };

  const analyzeStocks = async () => {
    setLoading(true);
    try {
      const results: Record<string, TechnicalIndicators> = {};

      for (const stock of savedStocks) {
        const response = await fetch(`/api/analyze?symbol=${encodeURIComponent(stock.symbol)}`);
        const data = await response.json();

        if (!response.ok || data.error) {
          throw new Error(`${stock.symbol}: ${data.message || data.error || '分析失败'}`);
        }

        results[stock.symbol] = data;
      }

      setAnalysisData(results);
      setMessage({ type: 'success', text: '分析完成' });
      setTimeout(() => setMessage(null), 3000);
    } catch (error) {
      console.error('分析失败:', error);
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : '分析失败，请重试',
      });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setLoading(false);
    }
  };

  const getSignalColor = (signal: string) => {
    if (signal.includes('买入')) return 'text-green-400';
    if (signal.includes('卖出')) return 'text-red-400';
    return 'text-yellow-400';
  };

  const getRSIColor = (rsi: number) => {
    if (rsi > 70) return 'text-red-400';
    if (rsi < 30) return 'text-green-400';
    return 'text-gray-300';
  };

  return (
    <div className="space-y-6">
      {/* Stock Configuration */}
      <div className="bg-slate-800 rounded-lg p-6 shadow-xl">
        <h2 className="text-2xl font-bold mb-4">配置股票/ETF列表</h2>

        {/* Message Display */}
        {message && (
          <div className={`mb-4 p-3 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-900/50 border border-green-500 text-green-200'
              : 'bg-red-900/50 border border-red-500 text-red-200'
          }`}>
            {message.text}
          </div>
        )}

        <div className="flex gap-4 mb-4">
          <div className="relative flex-1">
            <input
              type="text"
              value={stockInput}
              onChange={(e) => setStockInput(e.target.value)}
              placeholder="输入股票或ETF代码 (如: AAPL, QQQ, QQQI, SPCX)"
              className="w-full px-4 py-2 bg-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              onKeyDown={(e) => e.key === 'Enter' && !fetchingName && addStock()}
              onFocus={() => setIsInputFocused(true)}
              onBlur={() => setIsInputFocused(false)}
              disabled={fetchingName}
            />

            {isInputFocused && suggestions.length > 0 && (
              <div className="absolute z-10 mt-2 w-full overflow-hidden rounded-lg border border-slate-600 bg-slate-800 shadow-xl">
                {suggestions.map((stock) => (
                  <button
                    key={stock.symbol}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectSuggestion(stock)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-slate-700"
                  >
                    <span className="font-semibold text-white">{stock.symbol}</span>
                    <span className="truncate text-sm text-gray-400">{stock.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={addStock}
            disabled={fetchingName || !stockInput.trim()}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {fetchingName ? '查询中...' : '添加'}
          </button>
        </div>
        <p className="text-sm text-gray-400 mb-4">
          💡 只需输入股票或ETF代码，系统将自动查询并补充名称
        </p>

        <div className="flex flex-wrap gap-2 mb-4">
          {savedStocks.map((stock) => (
            <div
              key={stock.symbol}
              className="flex items-center gap-2 bg-slate-700 px-4 py-2 rounded-lg"
            >
              <span className="font-semibold">{stock.symbol}</span>
              <span className="text-gray-400">({stock.name})</span>
              <button
                onClick={() => removeStock(stock.symbol)}
                className="ml-2 text-red-400 hover:text-red-300"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <button
          onClick={analyzeStocks}
          disabled={loading || savedStocks.length === 0}
          className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
        >
          {loading ? '分析中...' : '开始分析'}
        </button>
      </div>

      {/* Analysis Results */}
      {Object.keys(analysisData).length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {savedStocks.map((stock) => {
            const data = analysisData[stock.symbol];
            if (!data) return null;

            return (
              <div key={stock.symbol} className="bg-slate-800 rounded-lg p-6 shadow-xl">
                <h3 className="text-xl font-bold mb-4">
                  {stock.symbol} - {stock.name}
                  <span className="ml-4 text-2xl">${data.price.toFixed(2)}</span>
                </h3>

                <div className="space-y-4">
                  {/* Technical Indicators */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-700 rounded-lg p-4">
                      <div className="text-gray-400 text-sm mb-1">RSI (14)</div>
                      <div className={`text-2xl font-bold ${getRSIColor(data.rsi)}`}>
                        {data.rsi.toFixed(2)}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {data.rsi > 70 ? '超买' : data.rsi < 30 ? '超卖' : '中性'}
                      </div>
                    </div>

                    <div className="bg-slate-700 rounded-lg p-4">
                      <div className="text-gray-400 text-sm mb-1">MACD</div>
                      <div className={`text-2xl font-bold ${data.macd.histogram > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {data.macd.histogram.toFixed(2)}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {data.macd.macd > data.macd.signal ? '金叉' : '死叉'}
                      </div>
                    </div>

                    <div className="bg-slate-700 rounded-lg p-4">
                      <div className="text-gray-400 text-sm mb-1">均线系统</div>
                      <div className="text-sm space-y-1">
                        <div>MA5: <span className="text-blue-400">${data.ma5.toFixed(2)}</span></div>
                        <div>MA20: <span className="text-purple-400">${data.ma20.toFixed(2)}</span></div>
                        <div>MA60: <span className="text-orange-400">${data.ma60.toFixed(2)}</span></div>
                      </div>
                    </div>

                    <div className="bg-slate-700 rounded-lg p-4">
                      <div className="text-gray-400 text-sm mb-1">综合信号</div>
                      <div className={`text-lg font-bold ${getSignalColor(data.signal)}`}>
                        {data.signal}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
