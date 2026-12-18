/**
 * Sanitizador & Normalizador de Texto para Narração Natural em Português (Angola / Portugal / Brasil).
 *
 * Resolve os 2 maiores defeitos de motores TTS (Neural HD e SpeechSynthesis):
 * 1. Impede leitura de símbolos, Markdown, emojis, URLs e caracteres técnicos;
 * 2. Nunca corta palavras a meio — recorta sempre em fronteira de frase completa
 *    e garante pontuação final para que a última sílaba nunca seja cortada.
 */

const ABBREVIATION_RULES: Array<[RegExp, string]> = [
  [/\b(\d[\d.,]*)\s*Kz\b/gi, '$1 Kwanzas'],
  [/\bKz\b/g, 'Kwanzas'],
  [/\bAOA\b/g, 'Kwanzas'],
  [/\bUSD\b/g, 'dólares'],
  [/\bEUR\b/g, 'euros'],
  [/\bWhatsApp\b/gi, 'Uatsap'],
  [/\bSaaS\b/g, 'Sás'],
  [/\bLMS\b/g, 'Área de Membros'],
  [/\bPDFs?\b/g, 'PDF'],
  [/\bCTAs?\b/g, 'chamada para acção'],
  [/\bROI\b/g, 'retorno sobre investimento'],
  [/\bA\/B\b/g, 'A ou B'],
  [/\b24\/7\b/g, '24 horas por dia'],
  [/\s*&\s*/g, ' e '],
  [/(\d)\s*%/g, '$1 por cento'],
  [/\+(\d)/g, 'mais $1'],
  [/(\d)\s*[x×]\b/gi, '$1 vezes'],
];

/**
 * Converte texto rico (Markdown, listas, emojis, links) em prosa limpa e natural para leitura em voz alta.
 */
export function prepareTextForNaturalSpeech(rawText: string, maxChars = 2400): string {
  if (!rawText || typeof rawText !== 'string') return '';

  let text = rawText
    // 1. Links Markdown [texto](url) -> texto
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]+\)/g, '$1')
    // 2. Remover URLs crus (https://..., http://..., www....)
    .replace(/\bhttps?:\/\/[^\s)]+/gi, '')
    .replace(/\bwww\.[^\s)]+/gi, '')
    // 3. Remover blocos de código e inline code ticks mantendo o texto
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    // 4. Remover marcações Markdown (negrito, itálico, títulos, citações)
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/(\*\*|__|~~)/g, '')
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/^\s*>\s?/gm, '')
    // 5. Remover marcadores de lista no início da linha (ex: "- ", "* ", "• ", "1.1: ")
    .replace(/^\s*[-*•▪▫◦▸►✓✔✅❌⚠️🔥🚀🎯📌✨💡⚡🎓🔑💬📊📈🤝🛡️🔔⏰🏆📣🎬🎥🔊🖼️⬜🟩🌌📜]+\s*/gm, '')
    // 6. Remover todos os emojis e símbolos pictográficos Unicode
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, ' ')
    // 7. Substituir setas, barras, pipes e travessões por pausas naturais
    .replace(/[→←↔⇒⇐➜➔➤]/g, ', ')
    .replace(/[•·|]/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/[_~^\\{}[\]<>@#$*=+]/g, ' ')
    // 8. Converter quebras de linha em pausas limpas (ponto final se a linha não termina em pontuação)
    .replace(/([^\s.,!?;:])\s*\n+\s*/g, '$1. ')
    .replace(/\n+/g, ' ');

  // 9. Normalizar abreviações para pronúncia natural em Português
  for (const [pattern, replacement] of ABBREVIATION_RULES) {
    text = text.replace(pattern, replacement);
  }

  // 10. Limpar pontuações duplicadas e espaços excessivos
  text = text
    .replace(/\s*([.,!?;:])\s*/g, '$1 ')
    .replace(/([.,!?;:])\s*([.,!?;:])+/g, '$1 ')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  // 11. Recorte seguro sem NUNCA cortar uma palavra ou frase a meio
  if (text.length > maxChars) {
    const slice = text.slice(0, maxChars);
    // Tenta terminar no último fim de frase completo (. ! ?)
    const lastSentenceEnd = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('? ')
    );
    if (lastSentenceEnd > maxChars * 0.5) {
      text = slice.slice(0, lastSentenceEnd + 1).trim();
    } else {
      // Fallback: último espaço completo antes do limite (nunca corta palavra a meio)
      const lastSpace = slice.lastIndexOf(' ');
      text = (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
    }
  }

  // 12. Garantir pontuação terminal limpa para evitar corte na última sílaba pelo motor neural
  if (!/[.!?]$/.test(text)) {
    text = `${text.replace(/[,;:\s]+$/, '')}.`;
  }

  return text;
}
