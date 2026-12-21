const CHAVE = 'lexico:v1';

export interface Estado {
  dia: string;
  palpites: string[];
}

export const chaveDoDia = (d: Date): string => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function carregar(dia: string): Estado {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Estado | null;
    if (e && e.dia === dia && Array.isArray(e.palpites)) return e;
  } catch {
    /* armazenamento indisponível: joga sem salvar */
  }
  return { dia, palpites: [] };
}

export function salvar(e: Estado): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(e));
  } catch {
    /* idem */
  }
}

export function apagar(): void {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* idem */
  }
}
