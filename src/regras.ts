export const TAM = 6;
export const TENTATIVAS = 6;

export type Marca = 'certa' | 'presente' | 'ausente';

export const semAcento = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Avalia um palpite contra a resposta (ambos sem acento), respeitando letras repetidas. */
export function avaliar(palpite: string, resposta: string): Marca[] {
  const marcas: Marca[] = Array(TAM).fill('ausente');
  const sobra: Record<string, number> = {};
  for (let i = 0; i < TAM; i++) {
    if (palpite[i] === resposta[i]) marcas[i] = 'certa';
    else sobra[resposta[i]] = (sobra[resposta[i]] ?? 0) + 1;
  }
  for (let i = 0; i < TAM; i++) {
    const l = palpite[i];
    if (marcas[i] !== 'certa' && sobra[l] > 0) {
      marcas[i] = 'presente';
      sobra[l]--;
    }
  }
  return marcas;
}
