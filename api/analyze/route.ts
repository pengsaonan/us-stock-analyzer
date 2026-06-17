import { NextRequest, NextResponse } from 'next/server';

// 技术指标计算函数
function calculateRSI(prices: number[], period: number = 14): number {
  if (prices.length < period) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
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
  const signal = macd * 0.8; // 简化版signal线
  const histogram = macd - signal;

  return { macd, signal, histogram };
}

function calculateEMA(prices: number[], period: number): number {
  if (prices.length === 0) return 0;

  const k = 2 / (period + 1);
  let ema = prices[0];

  for (let i = 1; i < Math.min(prices.length, period * 2); i++) {
    ema = prices[i] * k + ema * (1 - k);
  }

  return ema;
}

function calculateMA(prices: number[], period: number): number {
  if (prices.length < period) return prices[prices.length - 1];

  const slice = prices.slice(-period);
  return slice.reduce((sum, price) => sum + price, 0) / period;
}

function generateSignal(rsi: number, macd: any, price: number, ma20: number): string {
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

// 模拟获取股票数据（实际应该调用真实API）
async function getStockData(symbol: string) {
  // 这里应该调用真实的API，如Alpha Vantage, Finnhub等
  // 为了演示，我们生成模拟数据
  const basePrice = 150 + Math.random() * 50;
  const prices = Array.from({ length: 60 }, (_, i) => {
    return basePrice + Math.sin(i / 5) * 10 + (Math.random() - 0.5) * 5;
  });

  return {
    symbol,
    prices,
    currentPrice: prices[prices.length - 1],
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const symbol = searchParams.get('symbol');

  if (!symbol) {
    return NextResponse.json({ error: '缺少股票代码' }, { status: 400 });
  }

  try {
    // 获取股票数据
    const stockData = await getStockData(symbol);
    const { prices, currentPrice } = stockData;

    // 计算技术指标
    const rsi = calculateRSI(prices);
    const macd = calculateMACD(prices);
    const ma5 = calculateMA(prices, 5);
    const ma20 = calculateMA(prices, 20);
    const ma60 = calculateMA(prices, 60);

    // 生成交易信号
    const signal = generateSignal(rsi, macd, currentPrice, ma20);

    return NextResponse.json({
      price: currentPrice,
      rsi,
      macd,
      ma5,
      ma20,
      ma60,
      signal,
    });
  } catch (error) {
    console.error('分析失败:', error);
    return NextResponse.json({ error: '分析失败' }, { status: 500 });
  }
}
