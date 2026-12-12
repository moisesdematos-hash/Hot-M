export interface AngolanKycInput {
  kycBiNumber?: string | null;
  kycNif?: string | null;
}

export interface AngolanKycValidationResult {
  isValid: boolean;
  normalizedBi: string;
  normalizedNif: string;
  errorMessage?: string;
}

/**
 * Validates Angolan Creator/Affiliate KYC identification (Lei n.º 5/20 BCFT):
 * - Bilhete de Identidade (e.g. 001234567LA042) or Passport (7-20 alphanumeric chars)
 * - NIF AGT (Individual NIF matching BI or Corporate 10-digit NIF e.g. 5000123456)
 */
export function validateAngolanKyc(input: AngolanKycInput): AngolanKycValidationResult {
  const normalizedBi = String(input.kycBiNumber || '')
    .trim()
    .toUpperCase()
    .replace(/[\s.-]/g, '');
  const normalizedNif = String(input.kycNif || '')
    .trim()
    .toUpperCase()
    .replace(/[\s.-]/g, '');

  if (!normalizedBi) {
    return {
      isValid: false,
      normalizedBi,
      normalizedNif,
      errorMessage: 'Informe o número do Bilhete de Identidade (BI) ou Passaporte válido.',
    };
  }

  if (!/^[A-Z0-9]{7,20}$/.test(normalizedBi) || !/\d{4,}/.test(normalizedBi)) {
    return {
      isValid: false,
      normalizedBi,
      normalizedNif,
      errorMessage:
        'Formato de BI / Passaporte inválido. Exemplo de BI angolano: 001234567LA042.',
    };
  }

  if (!normalizedNif) {
    return {
      isValid: false,
      normalizedBi,
      normalizedNif,
      errorMessage: 'Informe o seu NIF (Número de Identificação Fiscal registado na AGT).',
    };
  }

  if (!/^[A-Z0-9]{9,20}$/.test(normalizedNif) || !/\d{5,}/.test(normalizedNif)) {
    return {
      isValid: false,
      normalizedBi,
      normalizedNif,
      errorMessage:
        'Formato de NIF inválido. Informe o NIF empresarial (10 dígitos, ex: 5000123456) ou NIF individual (14 caracteres do BI).',
    };
  }

  return {
    isValid: true,
    normalizedBi,
    normalizedNif,
  };
}
