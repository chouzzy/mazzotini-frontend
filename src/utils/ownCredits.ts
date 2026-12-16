import { AssetSummary } from '@/types/api';
import { PaginatedFoldersResponse } from '@/types/folders';

// Para o associado, a API devolve juntos os créditos dele e processos de clientes. Estas funções
// separam o que é dele com o que a própria resposta traz: fora de admin e operador, o investidor da
// linha é sempre o usuário logado, ou fica vazio quando o crédito não é dele.

export const onlyOwnAssets = (assets: AssetSummary[], userId?: string) =>
    userId ? assets.filter(asset => asset.investorId === userId) : [];

export function onlyOwnFolders(data?: PaginatedFoldersResponse): PaginatedFoldersResponse | undefined {
    if (!data) return data;
    const items = data.items
        .map(folder => {
            const assets = folder.assets.filter(asset => asset.mainInvestorName && asset.mainInvestorName !== 'N/A');
            return {
                ...folder,
                assets,
                totalCurrent: assets.reduce((sum, asset) => sum + asset.currentValue, 0),
                totalAcquisition: assets.reduce((sum, asset) => sum + (asset.investedValue ?? 0), 0),
            };
        })
        .filter(folder => folder.assets.length > 0);
    return { items, meta: { ...data.meta, total: items.length } };
}
