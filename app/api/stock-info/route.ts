import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { getRuntimeEnv } from '@/lib/runtime-env';

interface StockInfo {
  symbol: string;
  name: string;
}

interface NasdaqSearchResult {
  symbol?: string;
  name?: string;
}

// 常见股票/ETF名称映射
const KNOWN_SYMBOL_NAMES: Record<string, string> = {
  'QQQ': 'Invesco QQQ Trust (纳斯达克100ETF)',
  'QQQI': 'NEOS Nasdaq-100 High Income ETF',
  'SMH': 'VanEck Semiconductor ETF',
  'SPCX': 'Space Exploration Technologies Corp',
  'SPY': 'SPDR S&P 500 ETF Trust',
  'DIA': 'SPDR Dow Jones Industrial Average ETF',
  'IWM': 'iShares Russell 2000 ETF',
  'VOO': 'Vanguard S&P 500 ETF',
  'VTI': 'Vanguard Total Stock Market ETF',
  'GLD': 'SPDR Gold Trust',
  'SLV': 'iShares Silver Trust',
  'TLT': 'iShares 20+ Year Treasury Bond ETF',
  'XLF': 'Financial Select Sector SPDR Fund',
  'XLE': 'Energy Select Sector SPDR Fund',
  'XLK': 'Technology Select Sector SPDR Fund',
};

// 使用Finnhub获取股票信息
async function getStockInfoFromFinnhub(symbol: string): Promise<StockInfo> {
  const apiKey = await getRuntimeEnv('FINNHUB_API_KEY');

  if (!apiKey || apiKey === 'your_finnhub_api_key_here') {
    throw new Error('未配置Finnhub API Key');
  }

  const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${symbol}&token=${apiKey}`;

  const response = await axios.get(url, { timeout: 10000 });
  const data = response.data;

  if (!data || !data.name) {
    throw new Error('未找到股票信息');
  }

  return {
    symbol: (data.ticker || symbol).toUpperCase(),
    name: data.name,
  };
}

// 使用Alpha Vantage获取股票信息
async function getStockInfoFromAlphaVantage(symbol: string): Promise<StockInfo> {
  const apiKey = await getRuntimeEnv('ALPHA_VANTAGE_API_KEY');

  if (!apiKey || apiKey === 'your_alpha_vantage_api_key_here') {
    throw new Error('未配置Alpha Vantage API Key');
  }

  const url = `https://www.alphavantage.co/query?function=OVERVIEW&symbol=${symbol}&apikey=${apiKey}`;

  const response = await axios.get(url, { timeout: 10000 });
  const data = response.data;

  if (!data || !data.Name) {
    throw new Error('未找到股票信息');
  }

  return {
    symbol: (data.Symbol || symbol).toUpperCase(),
    name: data.Name,
  };
}

async function getStockInfoFromNasdaq(symbol: string): Promise<StockInfo> {
  const url = `https://api.nasdaq.com/api/autocomplete/slookup/10?search=${encodeURIComponent(symbol)}`;

  const response = await axios.get(url, {
    timeout: 10000,
    headers: {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'Mozilla/5.0',
      Origin: 'https://www.nasdaq.com',
      Referer: 'https://www.nasdaq.com/',
    },
  });
  const results = response.data?.data;

  if (!Array.isArray(results)) {
    throw new Error('无效的响应数据');
  }

  const exactMatch = results.find((item: NasdaqSearchResult) => item.symbol?.toUpperCase() === symbol);

  if (!exactMatch?.name) {
    throw new Error('未找到股票信息');
  }

  return {
    symbol,
    name: exactMatch.name,
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const symbol = searchParams.get('symbol');

  if (!symbol?.trim()) {
    return NextResponse.json({ error: '缺少股票代码' }, { status: 400 });
  }

  const upperSymbol = symbol.trim().toUpperCase();

  try {
    // 先检查本地精确映射
    if (KNOWN_SYMBOL_NAMES[upperSymbol]) {
      return NextResponse.json({
        symbol: upperSymbol,
        name: KNOWN_SYMBOL_NAMES[upperSymbol],
      });
    }

    // 先尝试 Finnhub
    try {
      const info = await getStockInfoFromFinnhub(upperSymbol);
      if (info.symbol === upperSymbol) {
        return NextResponse.json(info);
      }
      console.log(`Finnhub返回代码不匹配: ${info.symbol}`);
    } catch (error) {
      console.log(`Finnhub查询失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    // 尝试 Alpha Vantage
    try {
      const info = await getStockInfoFromAlphaVantage(upperSymbol);
      if (info.symbol === upperSymbol) {
        return NextResponse.json(info);
      }
      console.log(`Alpha Vantage返回代码不匹配: ${info.symbol}`);
    } catch (error) {
      console.log(`Alpha Vantage查询失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    try {
      const info = await getStockInfoFromNasdaq(upperSymbol);
      if (info.symbol === upperSymbol) {
        return NextResponse.json(info);
      }
      console.log(`Nasdaq返回代码不匹配: ${info.symbol}`);
    } catch (error) {
      console.log(`Nasdaq查询失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    return NextResponse.json({ error: `未找到股票代码 ${upperSymbol}` }, { status: 404 });
  } catch (error) {
    console.error('股票信息查询失败:', error);
    return NextResponse.json({
      error: '查询失败',
      message: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
