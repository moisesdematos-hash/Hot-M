import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';
import { AuthService } from '@/modules/auth/auth-service';
import { LedgerService } from '@/modules/ledger/ledger-service';
import { AI_PLANS, AiCreditsService } from '@/modules/ai-studio/ai-credits-service';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const planId = String(body.planId || '').toUpperCase();
    const plan = AI_PLANS.find((p) => p.id === planId);

    if (!plan || plan.priceAoa <= 0) {
      return NextResponse.json({ error: 'Plano ou pacote inválido.' }, { status: 400 });
    }

    const priceMinor = BigInt(plan.priceAoa * 100);
    const ledgerService = new LedgerService(supabase);
    const balance = await ledgerService.getUserBalanceSummary(session.id, 'AOA');

    if (balance.availableAmountMinor < priceMinor) {
      return NextResponse.json(
        {
          error: `SALDO_INSUFICIENTE: Saldo disponível de ${balance.availableAmount} Kz é insuficiente para ${plan.name} (${plan.priceLabel}). Use o pagamento via Multicaixa/PayPal.`,
        },
        { status: 422 }
      );
    }

    const admin = createAdminSupabaseClient();

    // Find Creator Balance Account & Platform Revenue Account for balanced double-entry ledger
    const { data: creatorAcc } = await admin
      .from('ledger_accounts')
      .select('id')
      .eq('owner_id', session.id)
      .in('account_type', ['CREATOR_BALANCE', 'SELLER_RECEIVABLE'])
      .eq('currency', 'AOA')
      .limit(1)
      .maybeSingle();

    let { data: platformAcc } = await admin
      .from('ledger_accounts')
      .select('id')
      .is('owner_id', null)
      .eq('account_type', 'PLATFORM_REVENUE')
      .eq('currency', 'AOA')
      .maybeSingle();

    if (!platformAcc) {
      const { data: created } = await admin
        .from('ledger_accounts')
        .insert({
          owner_id: null,
          account_type: 'PLATFORM_REVENUE',
          currency: 'AOA',
        })
        .select('id')
        .single();
      platformAcc = created;
    }

    if (creatorAcc && platformAcc) {
      const { data: tx } = await admin
        .from('ledger_transactions')
        .insert({
          reference_id: `billing_${plan.id}_${Date.now()}`,
          transaction_type: 'PLATFORM_SUBSCRIPTION',
          description: `HOT-M Billing: ${plan.name} (+${plan.monthlyCredits} créditos IA)`,
          currency: 'AOA',
        })
        .select('id')
        .single();

      if (tx) {
        await admin.from('ledger_entries').insert([
          {
            transaction_id: tx.id,
            account_id: creatorAcc.id,
            direction: 'DEBIT',
            amount_minor: priceMinor.toString(),
          },
          {
            transaction_id: tx.id,
            account_id: platformAcc.id,
            direction: 'CREDIT',
            amount_minor: priceMinor.toString(),
          },
        ]);
      }
    }

    const updatedWallet = await AiCreditsService.grantCredits({
      supabase: admin,
      userId: session.id,
      amount: plan.monthlyCredits,
      reason: `BILLING_${plan.id}`,
      planTier: plan.kind === 'SUBSCRIPTION' ? plan.tier : undefined,
    });

    return NextResponse.json({
      success: true,
      planName: plan.name,
      creditsAdded: plan.monthlyCredits,
      wallet: updatedWallet,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao ativar plano HOT-M.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
