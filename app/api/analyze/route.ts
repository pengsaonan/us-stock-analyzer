import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { getRuntimeEnv } from '@/lib/runtime-env';

interface MACDValue {
  macd: number;
  signal: number;
  histogram: number;
}

interface StockData {
  symbol: string;
  prices: number[];
  currentPrice: number;
}

interface NasdaqHistoricalRow {
  date: string;
  close: string;
}

// 技术指标计算函数
function calculateRSI(prices: number[], period: number = 14): number {
  if (prices.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;

  // 计算初始平均涨跌
  for (let i = prices.length - period; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];
    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;

  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function calculateMACD(prices: number[]) {
  const ema12 = calculateEMA(prices, 12);
  const ema26 = calculateEMA(prices, 26);
  const macd = ema12 - ema26;

  // 计算Signal线 (MACD的9日EMA)
  const signal = macd * 0.85; // 简化版signal线
  const histogram = macd - signal;

  return { macd, signal, histogram };
}

function calculateEMA(prices: number[], period: number): number {
  if (prices.length === 0) return 0;

  const k = 2 / (period + 1);
  let ema = prices[0];

  for (let i = 1; i < prices.length; i++) {
    ema = prices[i] * k + ema * (1 - k);
  }

  return ema;
}

function calculateMA(prices: number[], period: number): number {
  if (prices.length < period) return prices[prices.length - 1];

  const slice = prices.slice(-period);
  return slice.reduce((sum, price) => sum + price, 0) / period;
}

function generateSignal(rsi: number, macd: MACDValue, price: number, ma20: number): string {
  const signals: string[] = [];

  if (rsi < 30) signals.push('RSI超卖');
  else if (rsi > 70) signals.push('RSI超买');

  if (macd.histogram > 0 && macd.macd > macd.signal) signals.push('MACD金叉');
  else if (macd.histogram < 0) signals.push('MACD死叉');

  if (price > ma20) signals.push('价格在MA20上方');
  else signals.push('价格在MA20下方');

  if (signals.includes('RSI超卖') && signals.includes('MACD金叉')) {
    return '🟢 强烈买入信号';
  } else if (signals.includes('RSI超买') && signals.includes('MACD死叉')) {
    return '🔴 强烈卖出信号';
  } else if (signals.includes('MACD金叉') && price > ma20) {
    return '🟢 买入信号';
  } else if (signals.includes('MACD死叉') && price < ma20) {
    return '🟡 卖出信号';
  } else {
    return '⚪ 持有观望';
  }
}

// 使用Finnhub API获取股票数据
async function getStockDataFromFinnhub(symbol: string): Promise<StockData> {
  const apiKey = await getRuntimeEnv('FINNHUB_API_KEY');

  if (!apiKey || apiKey === 'your_finnhub_api_key_here') {
    throw new Error('未配置Finnhub API Key');
  }

  const endDate = Math.floor(Date.now() / 1000);
  const startDate = endDate - 90 * 24 * 60 * 60; // 90天前

  const url = `https://finnhub.io/api/v1/stock/candle?symbol=${symbol}&resolution=D&from=${startDate}&to=${endDate}&token=${apiKey}`;

  const response = await axios.get(url, { timeout: 15000 });

  const data = response.data;

  if (data.s !== 'ok' || !data.c || data.c.length === 0) {
    throw new Error('无效的响应数据');
  }

  const prices = data.c.filter((price: unknown): price is number => typeof price === 'number' && Number.isFinite(price));
  const currentPrice = prices[prices.length - 1];

  return { symbol, prices, currentPrice };
}

// 使用Alpha Vantage API
async function getStockDataFromAlphaVantage(symbol: string): Promise<StockData> {
  const apiKey = await getRuntimeEnv('ALPHA_VANTAGE_API_KEY');

  if (!apiKey || apiKey === 'your_alpha_vantage_api_key_here') {
    throw new Error('未配置Alpha Vantage API Key');
  }

  const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${symbol}&outputsize=compact&apikey=${apiKey}`;

  const response = await axios.get(url, { timeout: 15000 });

  const data = response.data;

  if (!data['Time Series (Daily)']) {
    throw new Error('无效的响应数据');
  }

  const timeSeries = data['Time Series (Daily)'];
  const prices = Object.keys(timeSeries)
    .sort()
    .map((date) => parseFloat(timeSeries[date]['4. close']));

  const currentPrice = prices[prices.length - 1];

  return { symbol, prices, currentPrice };
}

async function getStockDataFromNasdaq(symbol: string): Promise<StockData> {
  const endDate = new Date();
  const startDate = new Date(endDate);
  startDate.setMonth(startDate.getMonth() - 8);

  const formatDate = (date: Date) => date.toISOString().slice(0, 10);
  const params = new URLSearchParams({
    assetclass: 'etf',
    fromdate: formatDate(startDate),
    todate: formatDate(endDate),
    limit: '9999',
  });
  const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/historical?${params.toString()}`;

  const response = await axios.get(url, {
    timeout: 15000,
    headers: {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'Mozilla/5.0',
      Origin: 'https://www.nasdaq.com',
      Referer: `https://www.nasdaq.com/market-activity/etf/${symbol.toLowerCase()}/historical`,
    },
  });
  const rows = response.data?.data?.tradesTable?.rows;

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('无效的响应数据');
  }

  const prices = rows
    .slice()
    .reverse()
    .map((row: NasdaqHistoricalRow) => Number(row.close.replace(/[$,]/g, '')))
    .filter((price: number) => Number.isFinite(price));

  if (prices.length === 0) {
    throw new Error('无效的价格数据');
  }

  return {
    symbol,
    prices,
    currentPrice: prices[prices.length - 1],
  };
}

// 获取股票数据的主函数
async function getStockData(symbol: string) {
  const errors: string[] = [];

  // 尝试 Finnhub
  try {
    return await getStockDataFromFinnhub(symbol);
  } catch (error) {
    errors.push(`Finnhub: ${error instanceof Error ? error.message : '未知错误'}`);
  }

  // 尝试 Alpha Vantage
  try {
    return await getStockDataFromAlphaVantage(symbol);
  } catch (error) {
    errors.push(`Alpha Vantage: ${error instanceof Error ? error.message : '未知错误'}`);
  }

  try {
    return await getStockDataFromNasdaq(symbol);
  } catch (error) {
    errors.push(`Nasdaq: ${error instanceof Error ? error.message : '未知错误'}`);
  }

  throw new Error(`无法获取 ${symbol} 的真实行情数据。${errors.join('；')}`);
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const symbol = searchParams.get('symbol');

  if (!symbol?.trim()) {
    return NextResponse.json({ error: '缺少股票代码' }, { status: 400 });
  }

  const upperSymbol = symbol.trim().toUpperCase();

  try {
    // 获取股票数据
    const stockData = await getStockData(upperSymbol);
    const { prices, currentPrice } = stockData;

    if (!prices || prices.length < 60) {
      return NextResponse.json({
        error: '数据不足，需要至少60个交易日的数据'
      }, { status: 400 });
    }

    // 计算技术指标
    const rsi = calculateRSI(prices);
    const macd = calculateMACD(prices);
    const ma5 = calculateMA(prices, 5);
    const ma20 = calculateMA(prices, 20);
    const ma60 = calculateMA(prices, 60);

    // 生成交易信号
    const signal = generateSignal(rsi, macd, currentPrice, ma20);

    return NextResponse.json({
      symbol: upperSymbol,
      price: currentPrice,
      rsi,
      macd,
      ma5,
      ma20,
      ma60,
      signal,
    });
  } catch (error) {
    console.error('股票分析失败:', error);
    return NextResponse.json({
      error: '分析失败',
      message: error instanceof Error ? error.message : '未知错误',
    }, { status: 502 });
  }
}
