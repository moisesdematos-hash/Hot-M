import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { LedgerService } from '@/modules/ledger/ledger-service';

function escapeCsv(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const currency = (searchParams.get('currency') || 'AOA') as 'AOA' | 'USD' | 'EUR' | 'BRL';

    const ledgerService = new LedgerService(supabase);
    const statement = await ledgerService.getAccountStatement(session.id, currency, 500);

    const headers = ['Data', 'ID', 'Tipo', 'Direcao', 'Valor', 'Moeda', 'Descricao'];
    const rows = statement.map((entry) => [
      escapeCsv(new Date(entry.createdAt).toLocaleString('pt-AO')),
      escapeCsv(entry.id),
      escapeCsv(entry.transactionType),
      escapeCsv(entry.direction),
      escapeCsv(entry.amount),
      escapeCsv(currency),
      escapeCsv(entry.description),
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="extrato-hotm-${dateStamp}.csv"`,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao exportar extrato CSV';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
