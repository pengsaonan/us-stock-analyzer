import { NextRequest, NextResponse } from 'next/server';

// 模拟QDII基金数据（实际应该调用真实API）
async function getQDIIData(code: string) {
  // 实际应该调用：
  // 1. 东方财富网API获取场内价格
  // 2. 基金公司API获取实时净值
  // 3. 纳斯达克100指数实时数据

  // 为了演示，生成模拟数据
  const basePrice = 1.0 + Math.random() * 0.5;
  const randomPremium = (Math.random() - 0.5) * 5; // -2.5% 到 +2.5%

  const nav = basePrice;
  const price = nav * (1 + randomPremium / 100);
  const premium = ((price - nav) / nav) * 100;

  return {
    code,
    price: parseFloat(price.toFixed(4)),
    nav: parseFloat(nav.toFixed(4)),
    premium: parseFloat(premium.toFixed(2)),
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');

  if (!code) {
    return NextResponse.json({ error: '缺少基金代码' }, { status: 400 });
  }

  try {
    const data = await getQDIIData(code);
    return NextResponse.json(data);
  } catch (error) {
    console.error('获取QDII数据失败:', error);
    return NextResponse.json({ error: '获取数据失败' }, { status: 500 });
  }
}
