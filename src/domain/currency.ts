export const CURRENCY_CODE = 'XOF';
export const CURRENCY_LABEL = 'FCFA';

/**
 * Formate un montant entier en franc CFA sans décimales (ex. 25 000 FCFA).
 */
export function formatFcfa(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(rounded);
  // Remplace les espaces fines insécables par des espaces insécables classiques pour une lecture uniforme
  return `${formatted.replace(/[\u202f\u00a0]/g, ' ')} ${CURRENCY_LABEL}`;
}
