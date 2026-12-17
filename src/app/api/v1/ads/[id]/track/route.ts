import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/core/database/supabase-server';
import { getAdminOrFallbackClient } from '@/core/database/supabase-admin';
import { checkRateLimit, rateLimitExceededResponse } from '@/core/security/rate-limiter';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const trackSchema = z.object({
  event: z.enum(['IMPRESSION', 'CLICK']),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'ID de anúncio inválido.' }, { status: 400 });
    }

    const rl = checkRateLimit(request, {
      bucket: 'hotm_ads_track',
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
    }

    const parsed = trackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Evento inválido.' }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();
    const adminDb = getAdminOrFallbackClient(supabase);

    const { error } = await adminDb.rpc('track_hotm_ad_event', {
      p_ad_id: id,
      p_event_type: parsed.data.event,
    });

    if (error) {
      return NextResponse.json({ success: false, tracked: false });
    }

    return NextResponse.json({ success: true, tracked: true });
  } catch {
    return NextResponse.json({ success: false, tracked: false });
  }
}
