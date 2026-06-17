'use client';

import { useState } from 'react';
import StockAnalyzer from '@/components/StockAnalyzer';
import QDIIMonitor from '@/components/QDIIMonitor';
import FundPurchaseLimitMonitor from '@/components/FundPurchaseLimitMonitor';

export default function Home() {
  const [activeTab, setActiveTab] = useState<'stock' | 'qdii' | 'fundLimits'>('stock');

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-4xl font-bold mb-8 text-center bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500">
          美股/ETF投资分析工具
        </h1>

        {/* Tab Navigation */}
        <div className="flex justify-center mb-8">
          <div className="bg-slate-800 rounded-lg p-1 inline-flex">
            <button
              onClick={() => setActiveTab('stock')}
              className={`px-6 py-2 rounded-md transition-all ${
                activeTab === 'stock'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              股票/ETF技术分析
            </button>
            <button
              onClick={() => setActiveTab('qdii')}
              className={`px-6 py-2 rounded-md transition-all ${
                activeTab === 'qdii'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              QDII溢价率监控
            </button>
            <button
              onClick={() => setActiveTab('fundLimits')}
              className={`px-6 py-2 rounded-md transition-all ${
                activeTab === 'fundLimits'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              场外基金限购
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto">
          <div style={{ display: activeTab === 'stock' ? 'block' : 'none' }}>
            <StockAnalyzer />
          </div>
          <div style={{ display: activeTab === 'qdii' ? 'block' : 'none' }}>
            <QDIIMonitor />
          </div>
          <div style={{ display: activeTab === 'fundLimits' ? 'block' : 'none' }}>
            <FundPurchaseLimitMonitor />
          </div>
        </div>
      </div>
    </main>
  );
}
