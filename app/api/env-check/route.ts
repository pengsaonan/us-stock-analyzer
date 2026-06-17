import { NextResponse } from 'next/server';
import { getRuntimeEnv } from '@/lib/runtime-env';

export async function GET() {
  const finnhub = await getRuntimeEnv('FINNHUB_API_KEY');
  const alphaVantage = await getRuntimeEnv('ALPHA_VANTAGE_API_KEY');

  return NextResponse.json({
    FINNHUB_API_KEY: {
      configured: Boolean(finnhub),
      length: finnhub?.length || 0,
    },
    ALPHA_VANTAGE_API_KEY: {
      configured: Boolean(alphaVantage),
      length: alphaVantage?.length || 0,
    },
  });
}
