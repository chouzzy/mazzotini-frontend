import { describe, expect, it } from 'vitest';
import { csvCell } from '@/utils/csv';

describe('csvCell', () => {
    it('mantém o texto comum e o traço de campo vazio', () => {
        expect(csvCell('Cliente Exemplo')).toBe('"Cliente Exemplo"');
        expect(csvCell('-')).toBe('"-"');
        expect(csvCell(null)).toBe('""');
    });

    it('dobra as aspas e não deixa o texto virar fórmula', () => {
        expect(csvCell('Empresa "Exemplo"')).toBe('"Empresa ""Exemplo"""');
        expect(csvCell('=1+1')).toBe(`"'=1+1"`);
        expect(csvCell('@nome')).toBe(`"'@nome"`);
    });
});
