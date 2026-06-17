'use client';

import { useState, useEffect, useCallback } from 'react';

interface QDIIFund {
  code: string;
  name: string;
  price: number;
  nav: number;
  premium: number;
  updateTime: string;
}

const qdiiList = [
  { code: '159509', name: '景顺纳指科技ETF' },
  { code: '513100', name: '国泰纳指100ETF' },
  { code: '159941', name: '广发纳指100ETF' },
  { code: '159501', name: '华夏纳指100ETF' },
  { code: '513300', name: '华夏中概互联ETF' },
  { code: '159696', name: '汇添富纳指100ETF' },
  { code: '159660', name: '嘉实中概互联ETF' },
  { code: '513870', name: '博时纳指100ETF' },
  { code: '513390', name: '工银纳指100ETF' },
  { code: '159659', name: '易方达中概互联ETF' },
  { code: '159632', name: '华夏纳指科技ETF' },
  { code: '513110', name: '易方达纳指100ETF' },
  { code: '161130', name: '易方达纳指100LOF' },
];

const refreshIntervals = [
  { label: '30秒', value: 30000 },
  { label: '1分钟', value: 60000 },
  { label: '2分钟', value: 120000 },
  { label: '5分钟', value: 300000 },
  { label: '10分钟', value: 600000 },
];

export default function QDIIMonitor() {
  const [funds, setFunds] = useState<QDIIFund[]>([]);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState(60000);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetchQDIIData = useCallback(async () => {
    setLoading(true);
    try {
      const results: QDIIFund[] = [];

      for (const fund of qdiiList) {
        const response = await fetch(`/api/qdii?code=${fund.code}`);
        const data = await response.json();
        results.push({
          code: fund.code,
          name: data.name || fund.name, // 优先使用API返回的真实名称
          price: data.price,
          nav: data.nav,
          premium: data.premium,
          updateTime: new Date().toLocaleTimeString('zh-CN'),
        });
      }

      setFunds(results);
      setLastUpdate(new Date());
    } catch (error) {
      console.error('获取QDII数据失败:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // 组件挂载时自动加载一次数据
    fetchQDIIData();
  }, [fetchQDIIData]);

  useEffect(() => {
    if (autoRefresh) {
      const timer = setInterval(fetchQDIIData, refreshInterval);
      return () => clearInterval(timer);
    }
  }, [autoRefresh, refreshInterval, fetchQDIIData]);

  const getPremiumColor = (premium: number) => {
    if (premium > 2) return 'text-red-500 font-bold';
    if (premium > 0.5) return 'text-orange-400';
    if (premium > -0.5) return 'text-gray-300';
    if (premium > -2) return 'text-blue-400';
    return 'text-green-500 font-bold';
  };

  const getPremiumBgColor = (premium: number) => {
    if (premium > 2) return 'bg-red-900/20';
    if (premium > 0.5) return 'bg-orange-900/20';
    if (premium > -0.5) return 'bg-slate-700';
    if (premium > -2) return 'bg-blue-900/20';
    return 'bg-green-900/20';
  };

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <div className="bg-slate-800 rounded-lg p-6 shadow-xl">
        <h2 className="text-2xl font-bold mb-4">纳斯达克100 QDII溢价率监控</h2>

        <div className="flex flex-wrap items-center gap-4 mb-4">
          <button
            onClick={fetchQDIIData}
            disabled={loading}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? '获取中...' : '手动刷新'}
          </button>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="w-5 h-5 rounded bg-slate-700 border-slate-600 text-blue-600 focus:ring-2 focus:ring-blue-500"
              />
              <span>自动刷新</span>
            </label>
          </div>

          {autoRefresh && (
            <select
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="px-4 py-2 bg-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {refreshIntervals.map((interval) => (
                <option key={interval.value} value={interval.value}>
                  {interval.label}
                </option>
              ))}
            </select>
          )}

          {lastUpdate && (
            <span className="text-gray-400 text-sm ml-auto">
              最后更新: {lastUpdate.toLocaleTimeString('zh-CN')}
            </span>
          )}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-4 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-green-900/40 rounded"></div>
            <span className="text-gray-400">折价 &gt; 2%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-blue-900/40 rounded"></div>
            <span className="text-gray-400">折价 0.5-2%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-slate-700 rounded"></div>
            <span className="text-gray-400">平价 ±0.5%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-orange-900/40 rounded"></div>
            <span className="text-gray-400">溢价 0.5-2%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-red-900/40 rounded"></div>
            <span className="text-gray-400">溢价 &gt; 2%</span>
          </div>
        </div>
      </div>

      {/* QDII Funds Table */}
      {funds.length > 0 && (
        <div className="bg-slate-800 rounded-lg shadow-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-700">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-semibold">代码</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold">名称</th>
                  <th className="px-6 py-4 text-right text-sm font-semibold">场内价格</th>
                  <th className="px-6 py-4 text-right text-sm font-semibold">实时净值</th>
                  <th className="px-6 py-4 text-right text-sm font-semibold">溢价率</th>
                  <th className="px-6 py-4 text-right text-sm font-semibold">更新时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {funds.map((fund) => (
                  <tr
                    key={fund.code}
                    className={`${getPremiumBgColor(fund.premium)} hover:bg-slate-600/50 transition-colors`}
                  >
                    <td className="px-6 py-4 text-sm font-mono">{fund.code}</td>
                    <td className="px-6 py-4 text-sm">{fund.name}</td>
                    <td className="px-6 py-4 text-sm text-right font-mono">
                      ¥{fund.price.toFixed(4)}
                    </td>
                    <td className="px-6 py-4 text-sm text-right font-mono">
                      ¥{fund.nav.toFixed(4)}
                    </td>
                    <td className={`px-6 py-4 text-sm text-right font-mono ${getPremiumColor(fund.premium)}`}>
                      {fund.premium > 0 ? '+' : ''}{fund.premium.toFixed(2)}%
                    </td>
                    <td className="px-6 py-4 text-sm text-right text-gray-400">
                      {fund.updateTime}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Info Box */}
      <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-2 text-blue-400">💡 使用提示</h3>
        <ul className="space-y-1 text-sm text-gray-300">
          <li>• 溢价率 = (场内价格 - 实时净值) / 实时净值 × 100%</li>
          <li>• 正值表示溢价（场内价格高于净值），负值表示折价</li>
          <li>• 折价时买入可能获得套利机会，溢价时需谨慎</li>
          <li>• 开启自动刷新可实时监控溢价率变化</li>
        </ul>
      </div>
    </div>
  );
}
