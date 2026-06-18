import { NextRequest, NextResponse } from 'next/server';
import { readSharedCache, writeSharedCache } from '@/lib/shared-cache';

// 缓存配置
const CACHE_DURATION = 30000; // 30秒缓存
const CACHE_DURATION_SECONDS = CACHE_DURATION / 1000;
const ALL_QDII_CACHE_KEY = 'qdii:all';
interface QDIIData {
  code: string;
  name: string;
  price: number;
  nav: number;
  premium: number;
  updatedAt: string;
}

interface CacheEntry {
  data: QDIIData;
  timestamp: number;
}
const cache = new Map<string, CacheEntry>();
const qdiiCodes = [
  '159509',
  '513100',
  '159941',
  '159501',
  '513300',
  '159696',
  '159660',
  '513870',
  '513390',
  '159659',
  '159632',
  '513110',
  '161130',
];
let allFundsCache: { data: QDIIData[]; timestamp: number } | null = null;
let pendingAllFundsRequest: Promise<QDIIData[]> | null = null;
const pendingFundRequests = new Map<string, Promise<QDIIData>>();

const REQUEST_TIMEOUT_MS = 10000;
const COMMON_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
};

async function fetchText(url: string, headers?: HeadersInit): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`请求失败: HTTP ${response.status}`);
    }

    return response.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

// 获取基金名称（天天基金网）
async function getFundName(code: string): Promise<string> {
  try {
    const timestamp = Date.now();
    const url = `https://fundgz.1234567.com.cn/js/${code}.js?rt=${timestamp}`;

    const text = await fetchText(url, {
      ...COMMON_HEADERS,
      Referer: 'https://fund.eastmoney.com/',
    });

    // 返回格式: jsonpgz({"fundcode":"159941","name":"广发纳指100ETF",...});
    const match = text.match(/"name":"([^"]+)"/);

    if (match && match[1]) {
      return match[1];
    }

    return '未知基金';
  } catch (error) {
    console.error(`获取基金名称失败 (${code}):`, error);
    return '未知基金';
  }
}

// 获取基金实时估值净值（天天基金网）
async function getRealtimeNAV(code: string): Promise<number> {
  try {
    const timestamp = Date.now();
    const url = `https://fundgz.1234567.com.cn/js/${code}.js?rt=${timestamp}`;

    const text = await fetchText(url, {
      ...COMMON_HEADERS,
      Referer: 'https://fund.eastmoney.com/',
    });

    // 返回格式: jsonpgz({"fundcode":"159941","gsz":"1.234",...});
    const match = text.match(/"gsz":"([\d.]+)"/);

    if (match && match[1]) {
      return parseFloat(parseFloat(match[1]).toFixed(4));
    }

    // 如果没有实时估值，尝试获取最新净值
    const navMatch = text.match(/"dwjz":"([\d.]+)"/);
    if (navMatch && navMatch[1]) {
      return parseFloat(parseFloat(navMatch[1]).toFixed(4));
    }

    throw new Error('无法获取净值数据');
  } catch (error) {
    console.error(`获取实时净值失败 (${code}):`, error);
    throw error;
  }
}

// 获取基金场内实时价格（新浪财经）
async function getRealtimePrice(code: string): Promise<number> {
  try {
    const market = code.startsWith('5') ? 'sh' : 'sz';
    const url = `https://hq.sinajs.cn/list=${market}${code}`;

    const text = await fetchText(url, {
      ...COMMON_HEADERS,
      Referer: 'https://finance.sina.com.cn/',
    });

    // 新浪返回格式: var hq_str_sz159941="广发纳指100ETF,1.234,1.230,...";
    const match = text.match(/="([^"]+)"/);

    if (match && match[1]) {
      const parts = match[1].split(',');
      if (parts.length > 3) {
        const price = parseFloat(parts[3]); // 当前价
        return price;
      }
    }

    throw new Error('无法解析价格数据');
  } catch (error) {
    console.error(`获取场内价格失败 (${code}):`, error);
    throw error;
  }
}

function getCachedFund(code: string) {
  const cached = cache.get(code);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data;
  }

  return null;
}

async function loadQDIIData(code: string): Promise<QDIIData> {
  try {
    let price: number;
    let nav: number;
    let name = '未知基金';

    // 并行获取场内价格、净值和名称
    const [priceResult, navResult, nameResult] = await Promise.allSettled([
      getRealtimePrice(code),
      getRealtimeNAV(code),
      getFundName(code),
    ]);

    // 处理场内价格
    if (priceResult.status === 'fulfilled') {
      price = priceResult.value;
    } else {
      console.error(`所有价格API都失败了 (${code})`);
      throw new Error('获取场内价格失败');
    }

    // 处理净值
    if (navResult.status === 'fulfilled') {
      nav = navResult.value;
    } else {
      console.error(`获取净值失败 (${code})`);
      throw new Error('获取净值失败');
    }

    // 处理基金名称
    if (nameResult.status === 'fulfilled') {
      name = nameResult.value;
    }

    // 计算溢价率
    const premium = ((price - nav) / nav) * 100;

    const result = {
      code,
      name,
      price: parseFloat(price.toFixed(4)),
      nav: parseFloat(nav.toFixed(4)),
      premium: parseFloat(premium.toFixed(2)),
      updatedAt: new Date().toISOString(),
    };

    cache.set(code, {
      data: result,
      timestamp: Date.now(),
    });

    return result;

  } catch (error) {
    console.error('QDII API错误:', error);
    throw error;
  }
}

async function getQDIIData(code: string): Promise<QDIIData> {
  const cached = getCachedFund(code);
  if (cached) {
    return cached;
  }

  const pendingRequest = pendingFundRequests.get(code);
  if (pendingRequest) {
    return pendingRequest;
  }

  const request = loadQDIIData(code).finally(() => {
    pendingFundRequests.delete(code);
  });
  pendingFundRequests.set(code, request);
  return request;
}

async function loadAllQDIIData(): Promise<QDIIData[]> {
  const data = await Promise.all(qdiiCodes.map((code) => getQDIIData(code)));
  const timestamp = Date.now();

  allFundsCache = {
    data,
    timestamp,
  };

  await writeSharedCache(ALL_QDII_CACHE_KEY, data, CACHE_DURATION_SECONDS);
  return data;
}

async function getAllQDIIData(): Promise<QDIIData[]> {
  if (allFundsCache && Date.now() - allFundsCache.timestamp < CACHE_DURATION) {
    return allFundsCache.data;
  }

  const sharedCache = await readSharedCache<QDIIData[]>(ALL_QDII_CACHE_KEY);
  if (sharedCache) {
    allFundsCache = {
      data: sharedCache,
      timestamp: Date.now(),
    };
    for (const item of sharedCache) {
      cache.set(item.code, {
        data: item,
        timestamp: Date.now(),
      });
    }
    return sharedCache;
  }

  if (pendingAllFundsRequest) {
    return pendingAllFundsRequest;
  }

  pendingAllFundsRequest = loadAllQDIIData().finally(() => {
    pendingAllFundsRequest = null;
  });

  return pendingAllFundsRequest;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');

  try {
    if (!code) {
      const data = await getAllQDIIData();
      return NextResponse.json({
        updatedAt: new Date(Math.max(...data.map((item) => Date.parse(item.updatedAt)))).toISOString(),
        funds: data,
      });
    }

    const data = await getQDIIData(code);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({
      error: '获取数据失败',
      message: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
