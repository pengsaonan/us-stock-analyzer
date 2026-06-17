import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

// 缓存配置
const CACHE_DURATION = 30000; // 30秒缓存
interface CacheEntry {
  data: any;
  timestamp: number;
}
const cache = new Map<string, CacheEntry>();

// 获取基金场内实时价格（东方财富网）
async function getRealtimePrice(code: string): Promise<number> {
  try {
    // 深圳ETF使用 sz 前缀，上海ETF使用 sh 前缀
    const market = code.startsWith('5') ? 'sh' : 'sz';
    const secid = market === 'sh' ? '1' : '0';
    const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${secid}.${code}&fields=f43`;

    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      timeout: 10000,
    });

    const data = response.data;
    if (data?.data?.f43) {
      return parseFloat((data.data.f43 / 1000).toFixed(4));
    }

    throw new Error('无法获取价格数据');
  } catch (error) {
    console.error(`获取场内价格失败 (${code}):`, error);
    throw error;
  }
}

// 获取基金名称（天天基金网）
async function getFundName(code: string): Promise<string> {
  try {
    const timestamp = Date.now();
    const url = `https://fundgz.1234567.com.cn/js/${code}.js?rt=${timestamp}`;

    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://fund.eastmoney.com/',
      },
      timeout: 10000,
    });

    // 返回格式: jsonpgz({"fundcode":"159941","name":"广发纳指100ETF",...});
    const text = response.data;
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

    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://fund.eastmoney.com/',
      },
      timeout: 10000,
    });

    // 返回格式: jsonpgz({"fundcode":"159941","gsz":"1.234",...});
    const text = response.data;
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

// 备用方案：使用新浪财经API
async function getSinaData(code: string): Promise<number> {
  try {
    const market = code.startsWith('5') ? 'sh' : 'sz';
    const url = `https://hq.sinajs.cn/list=${market}${code}`;

    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://finance.sina.com.cn/',
      },
      timeout: 10000,
      responseType: 'text',
      responseEncoding: 'binary',
    });

    // 新浪返回格式: var hq_str_sz159941="广发纳指100ETF,1.234,1.230,...";
    const text = response.data;
    const match = text.match(/="([^"]+)"/);

    if (match && match[1]) {
      const parts = match[1].split(',');
      if (parts.length > 3) {
        const price = parseFloat(parts[3]); // 当前价
        return price;
      }
    }

    throw new Error('无法解析新浪数据');
  } catch (error) {
    console.error(`新浪API获取失败 (${code}):`, error);
    throw error;
  }
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');

  if (!code) {
    return NextResponse.json({ error: '缺少基金代码' }, { status: 400 });
  }

  // 检查缓存
  const cached = cache.get(code);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    console.log(`使用缓存数据: ${code}`);
    return NextResponse.json(cached.data);
  }

  try {
    let price: number;
    let nav: number;
    let name: string = '未知基金';

    // 并行获取场内价格、净值和名称
    const [priceResult, navResult, nameResult] = await Promise.allSettled([
      getRealtimePrice(code).catch(() => getSinaData(code)),
      getRealtimeNAV(code),
      getFundName(code),
    ]);

    // 处理场内价格
    if (priceResult.status === 'fulfilled') {
      price = priceResult.value;
    } else {
      console.error(`所有价格API都失败了 (${code})`);
      return NextResponse.json({
        error: '获取场内价格失败',
        code,
      }, { status: 500 });
    }

    // 处理净值
    if (navResult.status === 'fulfilled') {
      nav = navResult.value;
    } else {
      console.error(`获取净值失败 (${code})`);
      // 如果获取净值失败，使用场内价格作为临时净值
      nav = price;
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
    };

    // 更新缓存
    cache.set(code, {
      data: result,
      timestamp: Date.now(),
    });

    return NextResponse.json(result);

  } catch (error) {
    console.error('QDII API错误:', error);
    return NextResponse.json({
      error: '获取数据失败',
      message: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
