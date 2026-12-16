/**
 * Célula de CSV entre aspas. Um texto que começa com = + - @ viraria fórmula no Excel: o apóstrofo
 * na frente faz a planilha mostrar o texto como ele é.
 */
export const csvCell = (value: string | null | undefined): string => {
    const text = String(value ?? '');
    const safe = text.length > 1 && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
};
