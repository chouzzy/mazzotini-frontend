import { describe, it, expect } from 'vitest';
import { getStatusColor, getStatusLabel, isActiveStatus, isClosedStatus } from '@/utils/assetStatus';

describe('assetStatus', () => {
    it('em andamento: "Ativo", "Suspenso" e o legado "ACTIVE"', () => {
        expect(['Ativo', 'Suspenso', 'ACTIVE'].every(isActiveStatus)).toBe(true);
        expect(['Liquidado', 'PENDING_ENRICHMENT', '', null, undefined].some(isActiveStatus)).toBe(false);
    });

    it('a situação do Legal One aparece com o mesmo nome, com cor própria', () => {
        for (const [status, color] of [['Ativo', 'green'], ['Suspenso', 'orange'], ['Baixado', 'gray'], ['Arquivado', 'gray']]) {
            expect(getStatusLabel(status, 'client')).toBe(status);
            expect(getStatusColor(status, 'client')).toBe(color);
        }
    });

    it('encerrado: "Baixado", "Arquivado", "Liquidado", "Encerrado" e o legado "CLOSED"', () => {
        expect(['Baixado', 'Arquivado', 'Liquidado', 'Encerrado', 'CLOSED'].every(isClosedStatus)).toBe(true);
        expect(['Ativo', 'Suspenso', 'Em Negociação', 'FAILED_ENRICHMENT', null].some(isClosedStatus)).toBe(false);
    });

    it('o cliente nunca vê o status interno da integração', () => {
        expect(getStatusLabel('FAILED_ENRICHMENT', 'client')).toBe('Em processamento');
    });
});
