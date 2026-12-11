import { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { LmsService } from '@/modules/lms/lms-service';

export interface CertificateRecord {
  id: string;
  userId: string;
  productId: string;
  verificationCode: string;
  studentName: string;
  courseTitle: string;
  creatorName: string;
  workloadHours: number;
  issuedAt: string;
}

export class CertificateService {
  private client: SupabaseClient;
  private lmsService: LmsService;

  constructor(client: SupabaseClient, lmsService?: LmsService) {
    this.client = client;
    this.lmsService = lmsService || new LmsService(client);
  }

  static generateVerificationCode(): string {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `HOTM-${part1}-${part2}`;
  }

  async issueOrGetCertificate(userId: string, productId: string): Promise<CertificateRecord> {
    // 1. Return existing certificate if already issued
    const { data: existing } = await this.client
      .from('certificates')
      .select('*')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .maybeSingle();

    if (existing) {
      return this.mapRow(existing);
    }

    // 2. Verify access and 100% completion via LmsService
    const curriculum = await this.lmsService.getCourseCurriculum(productId, userId);

    if (!curriculum.hasAccess) {
      throw new Error('FORBIDDEN: Você precisa ter acesso ativo ao curso para emitir o certificado.');
    }

    if (curriculum.progress.totalLessons === 0 || curriculum.progress.percentage < 100) {
      throw new Error(
        `INCOMPLETE_COURSE: Conclua 100% das aulas para emitir o certificado (progresso atual: ${curriculum.progress.percentage}%).`
      );
    }

    // 3. Fetch student & creator names
    const { data: studentProfile } = await this.client
      .from('user_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle();

    const { data: product } = await this.client
      .from('products')
      .select('title, user_profiles(full_name)')
      .eq('id', productId)
      .maybeSingle();

    const creatorProfile = product?.user_profiles as unknown as { full_name?: string } | null;
    const verificationCode = CertificateService.generateVerificationCode();
    const workloadHours = Math.max(2, curriculum.progress.totalLessons * 2);

    const { data: created, error } = await this.client
      .from('certificates')
      .insert({
        user_id: userId,
        product_id: productId,
        verification_code: verificationCode,
        student_name: studentProfile?.full_name || 'Aluno HOT-M',
        course_title: curriculum.title || product?.title || 'Curso Oficial HOT-M',
        creator_name: creatorProfile?.full_name || 'HOT-M Academy',
        workload_hours: workloadHours,
      })
      .select('*')
      .single();

    if (error || !created) {
      throw new Error(`Falha ao emitir certificado: ${error?.message || 'Erro desconhecido'}`);
    }

    return this.mapRow(created);
  }

  async verifyByCode(code: string): Promise<CertificateRecord | null> {
    const normalized = code.trim().toUpperCase();
    const { data, error } = await this.client
      .from('certificates')
      .select('*')
      .eq('verification_code', normalized)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return this.mapRow(data);
  }

  private mapRow(row: {
    id: string;
    user_id: string;
    product_id: string;
    verification_code: string;
    student_name: string;
    course_title: string;
    creator_name: string;
    workload_hours: number;
    issued_at: string;
  }): CertificateRecord {
    return {
      id: row.id,
      userId: row.user_id,
      productId: row.product_id,
      verificationCode: row.verification_code,
      studentName: row.student_name,
      courseTitle: row.course_title,
      creatorName: row.creator_name,
      workloadHours: row.workload_hours,
      issuedAt: row.issued_at,
    };
  }
}
