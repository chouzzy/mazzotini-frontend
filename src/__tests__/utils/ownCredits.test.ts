import { describe, it, expect } from 'vitest';
import { onlyOwnAssets, onlyOwnFolders } from '@/utils/ownCredits';
import { getVisibleSideBarItems } from '@/app/data/sideBar';
import { AssetSummary } from '@/types/api';

const asset = (id: string, investorId: string | null) => ({ id, investorId }) as AssetSummary;
const folderAsset = (id: string, mainInvestorName: string, currentValue: number) => ({
    id, mainInvestorName, currentValue, investedValue: 10, legalOneId: 1, processNumber: id, originalCreditor: 'Credor', status: 'Ativo',
});
const folder = (id: string, assets: ReturnType<typeof folderAsset>[]) => ({
    id, folderCode: id, description: '', totalAcquisition: 999, totalCurrent: 999, assets,
});

describe('créditos próprios do associado', () => {
    it('a lista fica só com os processos em que ele é o cliente', () => {
        const list = [asset('meu', 'user-1'), asset('do-cliente', null)];
        expect(onlyOwnAssets(list, 'user-1').map(a => a.id)).toEqual(['meu']);
        // Sem o perfil carregado, nada: investorId vazio não pode casar com id ausente
        expect(onlyOwnAssets(list, undefined)).toEqual([]);
    });

    it('as pastas perdem os processos de clientes, e o total é refeito', () => {
        const result = onlyOwnFolders({
            items: [
                folder('mista', [folderAsset('meu', 'Associado Exemplo', 100), folderAsset('do-cliente', 'N/A', 500)]),
                folder('so-de-cliente', [folderAsset('outro', 'N/A', 700)]),
            ],
            meta: { total: 2, page: 1, limit: 999, totalPages: 1 },
        });
        expect(result?.items).toHaveLength(1);
        expect(result?.items[0]).toMatchObject({ id: 'mista', totalCurrent: 100, totalAcquisition: 10 });
    });
});

describe('menu do associado', () => {
    const hrefs = (...args: Parameters<typeof getVisibleSideBarItems>) => getVisibleSideBarItems(...args).map(i => i.href);

    it('com créditos próprios, mostra Meus Processos e Meus Documentos sem trocar de modo', () => {
        const menu = hrefs('ASSOCIATE', 'associate', true);
        expect(menu).toEqual(expect.arrayContaining(['/processos', '/meus-documentos', '/associado', '/associado/dashboard']));
        expect(menu).not.toContain('/dashboard');
    });

    it('sem créditos próprios, o menu continua o de antes', () => {
        const menu = hrefs('ASSOCIATE', 'associate', false);
        expect(menu).toContain('/associado');
        expect(menu).not.toContain('/processos');
        expect(menu).not.toContain('/meus-documentos');
    });

    it('no modo cliente, o menu é o do cliente', () => {
        expect(hrefs('ASSOCIATE', 'client', true)).toEqual(hrefs('INVESTOR', 'associate', false));
    });
});
