'use client';

import { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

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

export default function StockAnalyzer() {
  const [stocks, setStocks] = useState<StockConfig[]>(defaultStocks);
  const [stockInput, setStockInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [analysisData, setAnalysisData] = useState<Record<string, TechnicalIndicators>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [fetchingName, setFetchingName] = useState(false);

  const addStock = async () => {
    if (!stockInput.trim()) {
      setMessage({ type: 'error', text: '请输入股票代码' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    const symbol = stockInput.toUpperCase().trim();

    if (stocks.find(s => s.symbol === symbol)) {
      setMessage({ type: 'error', text: `股票 ${symbol} 已存在` });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    // 自动查询股票名称
    setFetchingName(true);
    try {
      const response = await fetch(`/api/stock-info?symbol=${symbol}`);
      const data = await response.json();

      if (data.error) {
        setMessage({ type: 'error', text: `查询失败: ${data.error}` });
        setTimeout(() => setMessage(null), 3000);
        return;
      }

      const newStock = { symbol: data.symbol, name: data.name };
      setStocks([...stocks, newStock]);
      setStockInput('');
      setNameInput('');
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
    setStocks(stocks.filter(s => s.symbol !== symbol));
  };

  const analyzeStocks = async () => {
    setLoading(true);
    try {
      const results: Record<string, TechnicalIndicators> = {};

      for (const stock of stocks) {
        const response = await fetch(`/api/analyze?symbol=${stock.symbol}`);
        const data = await response.json();
        results[stock.symbol] = data;
      }

      setAnalysisData(results);
    } catch (error) {
      console.error('分析失败:', error);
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
        <h2 className="text-2xl font-bold mb-4">配置股票列表</h2>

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
          <input
            type="text"
            value={stockInput}
            onChange={(e) => setStockInput(e.target.value)}
            placeholder="输入股票代码 (如: AAPL, QQQ, TSLA)"
            className="flex-1 px-4 py-2 bg-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            onKeyPress={(e) => e.key === 'Enter' && !fetchingName && addStock()}
            disabled={fetchingName}
          />
          <button
            onClick={addStock}
            disabled={fetchingName || !stockInput.trim()}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {fetchingName ? '查询中...' : '添加'}
          </button>
        </div>
        <p className="text-sm text-gray-400 mb-4">
          💡 只需输入股票代码，系统将自动查询并补充股票名称
        </p>

        <div className="flex flex-wrap gap-2 mb-4">
          {stocks.map((stock) => (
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
          disabled={loading || stocks.length === 0}
          className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
        >
          {loading ? '分析中...' : '开始分析'}
        </button>
      </div>

      {/* Analysis Results */}
      {Object.keys(analysisData).length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {stocks.map((stock) => {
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
