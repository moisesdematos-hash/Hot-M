/**
 * Utilitários de execução rápida (1-Clique) para os Agentes HOT-M:
 * 1. Link WhatsApp formatado para Angola (+244) & CPLP
 * 2. Extração estruturada de Copy (Headline, Subheadline, Bullets, CTA) para a Página de Vendas
 */

export function formatWhatsAppPhone(rawPhone?: string): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  // Telemóveis angolanos de 9 dígitos começados por 9 -> prefixo 244 automático
  if (digits.length === 9 && digits.startsWith('9')) {
    return `244${digits}`;
  }
  return digits;
}

export function cleanMarkdownForWhatsApp(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '*$1*')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^>\s*/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 1800);
}

export function buildWhatsAppShareUrl(reply: string, phone?: string): string {
  const cleanText = cleanMarkdownForWhatsApp(reply);
  const formattedPhone = formatWhatsAppPhone(phone);
  const encoded = encodeURIComponent(cleanText);
  return formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export interface ExtractedSalesCopy {
  headline: string;
  subheadline: string;
  ctaText: string;
  benefits: string[];
}

export function extractSalesPageCopyFromReply(
  reply: string,
  productTitle: string
): ExtractedSalesCopy {
  const lines = reply
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s>*#-]+/, '').replace(/\*\*/g, '').trim())
    .filter((l) => l.length > 0);

  const findLabeled = (patterns: RegExp[]): string | undefined => {
    for (const line of lines) {
      for (const rx of patterns) {
        const m = line.match(rx);
        if (m && m[1] && m[1].trim().length >= 5) {
          return m[1].trim().replace(/^["'«»]|["'«»]$/g, '');
        }
      }
    }
    return undefined;
  };

  const rawHeadline =
    findLabeled([
      /^(?:headline|título principal|titulo principal|promessa principal)\s*[:\-–]\s*(.+)$/i,
    ]) ||
    lines.find((l) => l.length >= 16 && l.length <= 160 && !l.endsWith(':')) ||
    `Domine ${productTitle} e Acelere Seus Resultados na HOT-M`;

  const rawSubheadline =
    findLabeled([/^(?:subheadline|subtítulo|subtitulo|promessa|descrição|descricao)\s*[:\-–]\s*(.+)$/i]) ||
    lines.find((l) => l !== rawHeadline && l.length >= 25 && l.length <= 320 && !l.endsWith(':')) ||
    `Acesso imediato ao método completo de ${productTitle} com pagamento seguro via Multicaixa Express.`;

  const rawCta =
    findLabeled([/^(?:cta|botão|botao|chamada para ação|chamada para acao)\s*[:\-–]\s*(.+)$/i]) ||
    'Garantir Meu Acesso Agora (Multicaixa)';

  const rawBullets = reply
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^([-•*✅⚡✔]|\d+[.)])\s+/.test(l))
    .map((l) =>
      l
        .replace(/^([-•*✅⚡✔]|\d+[.)])\s+/, '')
        .replace(/\*\*/g, '')
        .trim()
    )
    .filter((l) => l.length >= 8 && l.length <= 180)
    .slice(0, 6);

  const benefits =
    rawBullets.length >= 2
      ? rawBullets
      : [
          `Acesso imediato e completo a ${productTitle}`,
          'Pagamento 100% seguro via Multicaixa Express ou Referência',
          'Conteúdo prático e direto ao ponto para aplicar hoje mesmo',
          'Garantia protegida pela plataforma HOT-M',
        ];

  return {
    headline: rawHeadline.slice(0, 210),
    subheadline: rawSubheadline.slice(0, 580),
    ctaText: rawCta.slice(0, 78),
    benefits,
  };
}
