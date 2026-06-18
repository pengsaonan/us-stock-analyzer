import { NextResponse } from 'next/server';
import { deleteSharedKey, readSharedCache, readSharedJson, writeSharedCache } from '@/lib/shared-cache';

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
const GROUPS_KEY = 'fund-purchase-limits:groups';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0',
  Referer: 'https://fund.eastmoney.com/',
};

let cachedData: { data: FundLimitResponse; timestamp: number } | null = null;
let pendingRequest: { signature: string; request: Promise<FundLimitResponse> } | null = null;

interface FundLimitResponse {
  updatedAt: string;
  groupsSignature: string;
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

function isFundGroup(value: unknown): value is FundGroup {
  if (!value || typeof value !== 'object') return false;

  const group = value as Record<string, unknown>;
  return (
    typeof group.name === 'string'
    && group.name.trim() !== ''
    && Array.isArray(group.codes)
    && group.codes.every((code) => typeof code === 'string' && /^\d{6}$/.test(code))
  );
}

function validateFundGroups(value: unknown): FundGroup[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isFundGroup)) {
    throw new Error(`KV 配置 ${GROUPS_KEY} 格式错误`);
  }

  return value.map((group) => ({
    name: group.name.trim(),
    codes: group.codes,
  }));
}

function getGroupsSignature(groups: FundGroup[]): string {
  return JSON.stringify(groups.map((group) => ({
    name: group.name,
    codes: group.codes,
  })));
}

async function loadFundGroups(): Promise<{ groups: FundGroup[]; signature: string }> {
  const kvGroups = await readSharedJson<unknown>(GROUPS_KEY);

  if (!kvGroups) {
    throw new Error(`缺少 KV 配置 ${GROUPS_KEY}`);
  }

  const groups = validateFundGroups(kvGroups);
  return {
    groups,
    signature: getGroupsSignature(groups),
  };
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

async function loadFundPurchaseLimits(fundGroups: FundGroup[], groupsSignature: string): Promise<FundLimitResponse> {
  const fundNames = await loadFundNames();
  const groups = await Promise.all(
    fundGroups.map(async (group) => {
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
    groupsSignature,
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
  const groupConfig = await loadFundGroups();

  if (
    cachedData
    && cachedData.data.groupsSignature === groupConfig.signature
    && Date.now() - cachedData.timestamp < CACHE_DURATION_MS
  ) {
    return cachedData.data;
  }

  const sharedCache = await readSharedCache<FundLimitResponse>(CACHE_KEY);
  if (sharedCache?.groupsSignature === groupConfig.signature) {
    cachedData = {
      data: sharedCache,
      timestamp: Date.now(),
    };
    return sharedCache;
  }

  if (sharedCache && sharedCache.groupsSignature !== groupConfig.signature) {
    await deleteSharedKey(CACHE_KEY);
  }

  if (pendingRequest?.signature === groupConfig.signature) {
    return pendingRequest.request;
  }

  const request = loadFundPurchaseLimits(groupConfig.groups, groupConfig.signature).finally(() => {
    pendingRequest = null;
  });
  pendingRequest = {
    signature: groupConfig.signature,
    request,
  };

  return request;
}

export async function GET() {
  const data = await getFundPurchaseLimits();
  return NextResponse.json(data);
}
