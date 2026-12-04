export type Tecla = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey'>;

const APELIDOS: Record<string, string> = { del: 'delete', esc: 'escape', espaço: ' ' };

/** Diz se a tecla apertada corresponde a um atalho escrito como "Ctrl+Shift+S". */
export function combinaAtalho(tecla: Tecla, atalho: string): boolean {
  const partes = atalho.toLowerCase().split('+');
  const principal = partes.at(-1) ?? '';

  return (
    tecla.key.toLowerCase() === (APELIDOS[principal] ?? principal) &&
    tecla.ctrlKey === partes.includes('ctrl') &&
    tecla.shiftKey === partes.includes('shift') &&
    tecla.altKey === partes.includes('alt')
  );
}
