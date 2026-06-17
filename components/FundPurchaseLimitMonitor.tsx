'use client';

import { useCallback, useEffect, useState } from 'react';

interface FundLimitItem {
  code: string;
  name: string;
  purchaseStatus: string;
  limitAmount: string;
  buyableAmount: string;
}

interface FundLimitGroup {
  name: string;
  summary: {
    buyableCount: number;
    pausedCount: number;
    unknownCount: number;
  };
  items: FundLimitItem[];
}

interface FundLimitResponse {
  updatedAt: string;
  groups: FundLimitGroup[];
}

function getStatusColor(item: FundLimitItem) {
  if (item.buyableAmount === '0元') return 'text-red-400 font-semibold';
  if (item.buyableAmount === '未识别') return 'text-yellow-400';
  return 'text-green-400 font-semibold';
}

function getRowBg(item: FundLimitItem) {
  if (item.buyableAmount === '0元') return 'bg-red-900/10';
  if (item.buyableAmount === '未识别') return 'bg-yellow-900/10';
  return 'bg-green-900/10';
}

export default function FundPurchaseLimitMonitor() {
  const [data, setData] = useState<FundLimitResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const fetchFundLimits = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch('/api/fund-purchase-limits');
      const result = await response.json();

      if (!response.ok || result.error) {
        throw new Error(result.message || result.error || '获取限购数据失败');
      }

      setData(result);
    } catch (error) {
      console.error('获取场外基金限购数据失败:', error);
      setMessage(error instanceof Error ? error.message : '获取限购数据失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(fetchFundLimits, 0);
    return () => window.clearTimeout(timeoutId);
  }, [fetchFundLimits]);

  return (
    <div className="space-y-6">
      <div className="bg-slate-800 rounded-lg p-6 shadow-xl">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold mb-2">场外基金限购监控</h2>
            {data && (
              <p className="text-sm text-gray-400">
                最后更新: {new Date(data.updatedAt).toLocaleString('zh-CN')}
              </p>
            )}
          </div>

          <button
            onClick={fetchFundLimits}
            disabled={loading}
            className="ml-auto px-6 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? '获取中...' : '手动刷新'}
          </button>
        </div>

        {message && (
          <div className="mt-4 p-3 rounded-lg bg-red-900/50 border border-red-500 text-red-200">
            {message}
          </div>
        )}
      </div>

      {data?.groups.map((group) => (
        <div key={group.name} className="bg-slate-800 rounded-lg shadow-xl overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 px-6 py-4 bg-slate-700">
            <h3 className="text-lg font-semibold">{group.name}</h3>
            <span className="text-sm text-green-300">可买 {group.summary.buyableCount} 只</span>
            <span className="text-sm text-red-300">暂停 {group.summary.pausedCount} 只</span>
            {group.summary.unknownCount > 0 && (
              <span className="text-sm text-yellow-300">未识别 {group.summary.unknownCount} 只</span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-700/70">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">基金代码</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">基金名</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">申购状态</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">可申购额度</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">限购</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {group.items.map((item) => (
                  <tr key={item.code} className={`${getRowBg(item)} hover:bg-slate-600/50 transition-colors`}>
                    <td className="px-6 py-4 text-sm font-mono">{item.code}</td>
                    <td className="px-6 py-4 text-sm">{item.name}</td>
                    <td className="px-6 py-4 text-sm">{item.purchaseStatus}</td>
                    <td className={`px-6 py-4 text-sm ${getStatusColor(item)}`}>{item.buyableAmount}</td>
                    <td className="px-6 py-4 text-sm text-gray-300">{item.limitAmount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
