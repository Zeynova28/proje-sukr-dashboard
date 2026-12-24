import { NextResponse } from 'next/server';
import { requireServerAuth } from '@/lib/serverGuard';
import {
  calculateFxDifference,
  calculateHakedisTaxAndDeductions,
  MissingTaxParameterError,
  resolveExchangeRate,
  type CurrencyCode,
  type ExchangeRateRecord,
  type FxRateType,
  type HakedisTaxCalcInput,
} from '@/lib/taxFxPriceDiffEngine';

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: 'update',
    entityType: 'hakedis_tax_calc',
    entityId: 'calculate',
  });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      taxInput?: HakedisTaxCalcInput;
      fxInput?: {
        rates: ExchangeRateRecord[];
        currency: CurrencyCode;
        requestedDate: string;
        rateType?: FxRateType;
        currentRateForDiff?: number;
      };
    };

    if (!body.taxInput) {
      return NextResponse.json({ error: 'taxInput zorunludur.' }, { status: 400 });
    }

    const taxResult = calculateHakedisTaxAndDeductions(body.taxInput);

    let fxResult = null;
    let fxDifference = null;
    if (body.fxInput) {
      fxResult = resolveExchangeRate(
        body.fxInput.rates ?? [],
        body.fxInput.currency,
        body.fxInput.requestedDate,
        body.fxInput.rateType ?? 'forex_buying'
      );
      if (body.fxInput.currentRateForDiff && body.fxInput.currentRateForDiff > 0) {
        fxDifference = calculateFxDifference(
          body.fxInput.currency,
          taxResult.netPayable,
          fxResult.rate,
          body.fxInput.currentRateForDiff
        );
      }
    }

    return NextResponse.json({
      taxResult,
      fxResult,
      fxDifference,
    });
  } catch (err) {
    if (err instanceof MissingTaxParameterError) {
      return NextResponse.json(
        { error: err.message, code: err.code, paramCode: err.paramCode, asOfDate: err.asOfDate },
        { status: 422 }
      );
    }
    const message = err instanceof Error ? err.message : 'Vergi/kur hesaplama hatası';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
