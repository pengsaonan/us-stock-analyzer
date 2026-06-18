import { NextResponse } from 'next/server';
import { readSharedCache, writeSharedCache } from '@/lib/shared-cache';

interface FundGroup {
  name: string;
  codes: string[];
}

interface FundLimitItem {
  code: string;
  name: string;
  purchaseStatus: string;
  limitAmount: string;
  buyableAmount: string;
  buyableAmountNum: number;
  statusRank: number;
}

interface FundNameSearchItem extends Array<string> {
  0: string;
  2: string;
}

const SEARCH_JS_URL = 'https://fund.eastmoney.com/js/fundcode_search.js';
const PURCHASE_PAGE_URL = 'https://fundf10.eastmoney.com/jjjz_{code}.html';
const REQUEST_TIMEOUT_MS = 20000;
const CACHE_DURATION_MS = 5 * 60 * 1000;
const CACHE_DURATION_SECONDS = CACHE_DURATION_MS / 1000;
const CACHE_KEY = 'fund-purchase-limits:all';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0',
  Referer: 'https://fund.eastmoney.com/',
};

const FUND_GROUPS: FundGroup[] = [
  {
    name: '纳斯达克100',
    codes: [
      '000834',
      '040046',
      '161130',
      '270042',
      '160213',
      '015299',
      '016055',
      '016452',
      '016532',
      '018043',
      '018966',
      '019172',
      '019441',
      '019524',
      '019547',
      '019736',
    ],
  },
  {
    name: '标普500',
    codes: ['017641', '050025', '161125', '050025', '096001'],
  },
  {
    name: '主动&日韩',
    codes: ['006373', '016664', '021662', '017091', '161128'],
  },
];

let cachedData: { data: FundLimitResponse; timestamp: number } | null = null;
let pendingRequest: Promise<FundLimitResponse> | null = null;

interface FundLimitResponse {
  updatedAt: string;
  groups: {
    name: string;
    summary: ReturnType<typeof summarizeItems>;
    items: FundLimitItem[];
  }[];
}

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: HEADERS,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`请求失败: HTTP ${response.status}`);
    }

    return await response.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function loadFundNames(): Promise<Record<string, string>> {
  const raw = await fetchText(SEARCH_JS_URL);
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');

  if (start === -1 || end === -1) {
    throw new Error('fundcode_search.js 解析失败');
  }

  const data = JSON.parse(raw.slice(start, end + 1)) as FundNameSearchItem[];
  const mapping: Record<string, string> = {};

  for (const item of data) {
    if (item.length >= 3) {
      mapping[String(item[0])] = String(item[2]);
    }
  }

  return mapping;
}

function cleanText(value: string): string {
  return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseAmountToNumber(amount: string | null): number {
  if (!amount) return -1;
  if (amount === '0元') return 0;

  const match = amount.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return -1;

  let value = Number(match[1]);
  if (amount.includes('万')) value *= 10000;
  if (amount.includes('亿')) value *= 100000000;
  return value;
}

function parsePurchaseInfo(html: string) {
  const match = html.match(/交易状态：\s*<span>(.*?)<\/span>([\s\S]*?)(?:<\/label>|<\/p>)/);

  if (!match) {
    return {
      purchaseStatus: null,
      limitAmount: null,
      buyableAmount: null,
    };
  }

  const purchaseStatus = cleanText(match[1]);
  const tail = cleanText(match[2]);
  const limitMatch = tail.match(/单日累计购买上限\s*([^）)]+)/);
  const limitAmount = limitMatch?.[1]?.trim() || null;
  let buyableAmount: string | null = null;

  if (purchaseStatus === '暂停申购') {
    buyableAmount = '0元';
  } else if (limitAmount) {
    buyableAmount = limitAmount;
  } else if (purchaseStatus === '开放申购' || purchaseStatus === '开放') {
    buyableAmount = '不限额/页面未写明';
  }

  return {
    purchaseStatus,
    limitAmount,
    buyableAmount,
  };
}

async function loadFundSnapshot(code: string, fundNames: Record<string, string>): Promise<FundLimitItem> {
  const html = await fetchText(PURCHASE_PAGE_URL.replace('{code}', code));
  const purchaseInfo = parsePurchaseInfo(html);
  const buyableAmount = purchaseInfo.buyableAmount || '未识别';
  const item = {
    code,
    name: fundNames[code] || code,
    purchaseStatus: purchaseInfo.purchaseStatus || '未识别',
    limitAmount: purchaseInfo.limitAmount || '未识别',
    buyableAmount,
    buyableAmountNum: parseAmountToNumber(buyableAmount),
    statusRank: buyableAmount !== '0元' && buyableAmount !== '未识别' ? 0 : 1,
  };

  return item;
}

function summarizeItems(items: FundLimitItem[]) {
  return {
    buyableCount: items.filter((item) => item.buyableAmount !== '0元' && item.buyableAmount !== '未识别').length,
    pausedCount: items.filter((item) => item.buyableAmount === '0元').length,
    unknownCount: items.filter((item) => item.buyableAmount === '未识别').length,
  };
}

async function loadFundPurchaseLimits(): Promise<FundLimitResponse> {
  const fundNames = await loadFundNames();
  const groups = await Promise.all(
    FUND_GROUPS.map(async (group) => {
      const uniqueCodes = Array.from(new Set(group.codes));
      const items = await Promise.all(uniqueCodes.map((code) => loadFundSnapshot(code, fundNames)));
      const sortedItems = items.sort((a, b) => (
        a.statusRank - b.statusRank
        || b.buyableAmountNum - a.buyableAmountNum
        || a.code.localeCompare(b.code)
      ));

      return {
        name: group.name,
        summary: summarizeItems(sortedItems),
        items: sortedItems,
      };
    })
  );
  const data = {
    updatedAt: new Date().toISOString(),
    groups,
  };

  cachedData = {
    data,
    timestamp: Date.now(),
  };

  await writeSharedCache(CACHE_KEY, data, CACHE_DURATION_SECONDS);
  return data;
}

async function getFundPurchaseLimits(): Promise<FundLimitResponse> {
  if (cachedData && Date.now() - cachedData.timestamp < CACHE_DURATION_MS) {
    return cachedData.data;
  }

  const sharedCache = await readSharedCache<FundLimitResponse>(CACHE_KEY);
  if (sharedCache) {
    cachedData = {
      data: sharedCache,
      timestamp: Date.now(),
    };
    return sharedCache;
  }

  if (pendingRequest) {
    return pendingRequest;
  }

  pendingRequest = loadFundPurchaseLimits().finally(() => {
    pendingRequest = null;
  });

  return pendingRequest;
}

export async function GET() {
  const data = await getFundPurchaseLimits();
  return NextResponse.json(data);
}
