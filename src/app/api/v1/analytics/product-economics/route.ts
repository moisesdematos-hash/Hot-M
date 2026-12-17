import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import {
  ProductEconomicsService,
  type ReferenceCurrency,
} from '@/modules/analytics/product-economics-service';

const ALLOWED_CURRENCIES: ReferenceCurrency[] = ['AOA', 'USD', 'EUR', 'BRL'];

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const url = new URL(request.url);
    const rawScope = (url.searchParams.get('scope') || 'CREATOR').toUpperCase();
    const scope = rawScope === 'ADMIN' ? 'ADMIN' : 'CREATOR';
    const productId = url.searchParams.get('productId') || undefined;
    const rawCurrency = (url.searchParams.get('currency') || 'AOA').toUpperCase() as ReferenceCurrency;
    const referenceCurrency: ReferenceCurrency = ALLOWED_CURRENCIES.includes(rawCurrency)
      ? rawCurrency
      : 'AOA';

    const db = getAdminOrFallbackClient(supabase);
    const service = new ProductEconomicsService(db);

    const report = await service.getEconomicsReport(
      {
        userId: session.id,
        roles: session.roles,
      },
      {
        scope,
        productId,
        referenceCurrency,
      }
    );

    const isAdminOrFinance = session.roles.some(
      (r) => r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'FINANCE'
    );

    return NextResponse.json({
      success: true,
      canViewAdminScope: isAdminOrFinance,
      economics: report,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erro ao calcular Product Economics';
    const status = message.includes('FORBIDDEN')
      ? 403
      : message.includes('NOT_FOUND')
      ? 404
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
