import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

// 常见ETF名称映射
const ETF_NAMES: Record<string, string> = {
  'QQQ': 'Invesco QQQ Trust (纳斯达克100ETF)',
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
async function getStockInfoFromFinnhub(symbol: string) {
  const apiKey = process.env.FINNHUB_API_KEY;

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
    symbol: symbol.toUpperCase(),
    name: data.name,
  };
}

// 使用Alpha Vantage获取股票信息
async function getStockInfoFromAlphaVantage(symbol: string) {
  const apiKey = process.env.ALPHA_VANTAGE_API_KEY;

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
    symbol: symbol.toUpperCase(),
    name: data.Name,
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const symbol = searchParams.get('symbol');

  if (!symbol) {
    return NextResponse.json({ error: '缺少股票代码' }, { status: 400 });
  }

  const upperSymbol = symbol.toUpperCase();

  try {
    // 先检查是否是常见ETF
    if (ETF_NAMES[upperSymbol]) {
      return NextResponse.json({
        symbol: upperSymbol,
        name: ETF_NAMES[upperSymbol],
      });
    }

    // 先尝试 Finnhub
    try {
      const info = await getStockInfoFromFinnhub(upperSymbol);
      return NextResponse.json(info);
    } catch (error) {
      console.log(`Finnhub查询失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    // 尝试 Alpha Vantage
    try {
      const info = await getStockInfoFromAlphaVantage(upperSymbol);
      return NextResponse.json(info);
    } catch (error) {
      console.log(`Alpha Vantage查询失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    // 如果都失败，返回代码作为名称
    return NextResponse.json({
      symbol: upperSymbol,
      name: upperSymbol,
    });
  } catch (error) {
    console.error('股票信息查询失败:', error);
    return NextResponse.json({
      error: '查询失败',
      message: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
