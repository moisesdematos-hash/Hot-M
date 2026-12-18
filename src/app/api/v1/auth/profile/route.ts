import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { AuthService } from '@/modules/auth/auth-service';
import { validateAngolanKyc } from '@/core/fintech/kyc-ao';

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Nome muito curto').max(120).optional(),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  avatarUrl: z.string().url('URL de avatar inválida').optional().or(z.literal('')),
  newPassword: z.string().min(8, 'Nova senha deve ter no mínimo 8 caracteres').max(128).optional().or(z.literal('')),
  kycBiNumber: z.string().trim().max(30).optional().or(z.literal('')),
  kycNif: z.string().trim().max(30).optional().or(z.literal('')),
  kycDocumentUrl: z.string().url('URL do comprovativo KYC inválida').optional().or(z.literal('')),
  // Campos Profissionais
  headline: z.string().trim().max(120).optional().or(z.literal('')),
  bio: z.string().trim().max(1200).optional().or(z.literal('')),
  companyName: z.string().trim().max(120).optional().or(z.literal('')),
  specialty: z.string().trim().max(80).optional().or(z.literal('')),
  location: z.string().trim().max(80).optional().or(z.literal('')),
  country: z.string().trim().max(60).optional().or(z.literal('')),
  websiteUrl: z.string().trim().max(240).optional().or(z.literal('')),
  instagram: z.string().trim().max(80).optional().or(z.literal('')),
  linkedin: z.string().trim().max(160).optional().or(z.literal('')),
  youtube: z.string().trim().max(160).optional().or(z.literal('')),
  tiktok: z.string().trim().max(80).optional().or(z.literal('')),
  preferredVoiceId: z.string().trim().max(60).optional().or(z.literal('')),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const [{ data: profile }, { data: authData }] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('id, email, full_name, phone, avatar_url, created_at')
        .eq('id', session.id)
        .maybeSingle(),
      supabase.auth.getUser(),
    ]);

    const meta = (authData?.user?.user_metadata || {}) as Record<string, unknown>;
    const kycBiNumber = typeof meta.kyc_bi_number === 'string' ? meta.kyc_bi_number : '';
    const kycNif = typeof meta.kyc_nif === 'string' ? meta.kyc_nif : '';
    const kycDocumentUrl = typeof meta.kyc_document_url === 'string' ? meta.kyc_document_url : '';
    const kycSubmittedAt = typeof meta.kyc_submitted_at === 'string' ? meta.kyc_submitted_at : null;

    const isAdminExempt = session.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
    const kycCheck = validateAngolanKyc({ kycBiNumber, kycNif });

    return NextResponse.json({
      success: true,
      profile: {
        id: session.id,
        email: profile?.email || session.email,
        fullName: profile?.full_name || session.fullName || '',
        phone: profile?.phone || '',
        avatarUrl: profile?.avatar_url || '',
        roles: session.roles,
        createdAt: profile?.created_at || null,
        professional: {
          headline: typeof meta.pro_headline === 'string' ? meta.pro_headline : '',
          bio: typeof meta.pro_bio === 'string' ? meta.pro_bio : '',
          companyName: typeof meta.pro_company === 'string' ? meta.pro_company : '',
          specialty: typeof meta.pro_specialty === 'string' ? meta.pro_specialty : '',
          location: typeof meta.pro_location === 'string' ? meta.pro_location : '',
          country: typeof meta.pro_country === 'string' ? meta.pro_country : 'Angola',
          websiteUrl: typeof meta.pro_website === 'string' ? meta.pro_website : '',
          instagram: typeof meta.pro_instagram === 'string' ? meta.pro_instagram : '',
          linkedin: typeof meta.pro_linkedin === 'string' ? meta.pro_linkedin : '',
          youtube: typeof meta.pro_youtube === 'string' ? meta.pro_youtube : '',
          tiktok: typeof meta.pro_tiktok === 'string' ? meta.pro_tiktok : '',
          preferredVoiceId: typeof meta.pro_preferred_voice === 'string' ? meta.pro_preferred_voice : 'ao-duarte',
        },
        kyc: {
          biNumber: kycBiNumber,
          nif: kycNif,
          documentUrl: kycDocumentUrl,
          submittedAt: kycSubmittedAt,
          isVerified: isAdminExempt || kycCheck.isValid,
          isAdminExempt,
        },
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar perfil';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const authService = new AuthService(supabase);
    const session = await authService.getCurrentSession();

    if (!session) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });

    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dados de perfil inválidos', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const {
      fullName,
      phone,
      avatarUrl,
      newPassword,
      kycBiNumber,
      kycNif,
      kycDocumentUrl,
      headline,
      bio,
      companyName,
      specialty,
      location,
      country,
      websiteUrl,
      instagram,
      linkedin,
      youtube,
      tiktok,
      preferredVoiceId,
    } = parsed.data;

    // Validate KYC if user is submitting or updating BI / NIF
    let kycMetadataUpdate: Record<string, unknown> | null = null;
    const hasKycInput =
      (kycBiNumber !== undefined && kycBiNumber.trim() !== '') ||
      (kycNif !== undefined && kycNif.trim() !== '');

    if (hasKycInput) {
      const check = validateAngolanKyc({ kycBiNumber, kycNif });
      if (!check.isValid) {
        return NextResponse.json(
          { error: check.errorMessage || 'Dados KYC (BI / NIF) inválidos.' },
          { status: 400 }
        );
      }
      kycMetadataUpdate = {
        kyc_bi_number: check.normalizedBi,
        kyc_nif: check.normalizedNif,
        kyc_document_url: kycDocumentUrl || null,
        kyc_submitted_at: new Date().toISOString(),
      };
    } else if (kycDocumentUrl !== undefined && kycDocumentUrl.trim() !== '') {
      kycMetadataUpdate = {
        kyc_document_url: kycDocumentUrl.trim(),
      };
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (fullName !== undefined) updatePayload.full_name = fullName;
    if (phone !== undefined) updatePayload.phone = phone || null;
    if (avatarUrl !== undefined) updatePayload.avatar_url = avatarUrl || null;

    const { error: profErr } = await supabase
      .from('user_profiles')
      .update(updatePayload)
      .eq('id', session.id);

    if (profErr) {
      return NextResponse.json({ error: `Erro ao atualizar perfil: ${profErr.message}` }, { status: 400 });
    }

    const proMetadataUpdate: Record<string, unknown> = {};
    if (headline !== undefined) proMetadataUpdate.pro_headline = headline;
    if (bio !== undefined) proMetadataUpdate.pro_bio = bio;
    if (companyName !== undefined) proMetadataUpdate.pro_company = companyName;
    if (specialty !== undefined) proMetadataUpdate.pro_specialty = specialty;
    if (location !== undefined) proMetadataUpdate.pro_location = location;
    if (country !== undefined) proMetadataUpdate.pro_country = country;
    if (websiteUrl !== undefined) proMetadataUpdate.pro_website = websiteUrl;
    if (instagram !== undefined) proMetadataUpdate.pro_instagram = instagram;
    if (linkedin !== undefined) proMetadataUpdate.pro_linkedin = linkedin;
    if (youtube !== undefined) proMetadataUpdate.pro_youtube = youtube;
    if (tiktok !== undefined) proMetadataUpdate.pro_tiktok = tiktok;
    if (preferredVoiceId !== undefined) proMetadataUpdate.pro_preferred_voice = preferredVoiceId;

    const mergedMetaUpdate = {
      ...proMetadataUpdate,
      ...(kycMetadataUpdate || {}),
    };
    const hasMetaUpdate = Object.keys(mergedMetaUpdate).length > 0;

    if (hasMetaUpdate || (newPassword && newPassword.trim().length >= 8)) {
      const authUpdate: { password?: string; data?: Record<string, unknown> } = {};
      if (newPassword && newPassword.trim().length >= 8) {
        authUpdate.password = newPassword.trim();
      }
      if (hasMetaUpdate) {
        authUpdate.data = mergedMetaUpdate;
      }

      const { error: authErr } = await supabase.auth.updateUser(authUpdate);
      if (authErr) {
        return NextResponse.json(
          { error: `Perfil salvo, mas falha ao guardar segurança/KYC: ${authErr.message}` },
          { status: 400 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: kycMetadataUpdate
        ? 'Perfil e Verificação KYC (BI & NIF) atualizados com sucesso! Saques bancários liberados.'
        : newPassword
        ? 'Perfil e senha atualizados com sucesso!'
        : 'Perfil atualizado com sucesso!',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar perfil';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
