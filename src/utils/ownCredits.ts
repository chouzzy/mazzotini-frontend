import { AssetSummary } from '@/types/api';
import { PaginatedFoldersResponse } from '@/types/folders';
import { isInternalIntegrationStatus } from '@/utils/assetStatus';

// Para o associado, a API devolve juntos os créditos dele e processos de clientes. Estas funções
// separam o que é dele com o que a própria resposta traz: fora de admin e operador, o investidor da
// linha é sempre o usuário logado, ou fica vazio quando o crédito não é dele.

const ROLES_CLAIM = 'https://mazzotini.awer.co/roles';

/**
 * Se o usuário é associado, pelo perfil ou pelo token. A aprovação do cadastro grava INVESTOR no
 * banco até para o associado, e a API monta as listas pelo papel do token.
 */
export function hasAssociateRole(profileRole?: string, user?: Record<string, unknown>): boolean {
    const claim = user?.[ROLES_CLAIM];
    const roles = [profileRole, ...(Array.isArray(claim) ? claim : [])];
    return roles.includes('ASSOCIATE') && !roles.includes('ADMIN') && !roles.includes('OPERATOR');
}

/** Quantos créditos aparecem nas listas: a API esconde os que ainda não vieram do Legal One. */
export const countListedCredits = (investments?: { status: string }[]) =>
    (investments ?? []).filter(investment => !isInternalIntegrationStatus(investment.status)).length;

/** Página montada na tela, para a lista que veio inteira e foi filtrada aqui. */
export const paginate = <T,>(items: T[], page: number, limit: number) => ({
    items: items.slice((page - 1) * limit, page * limit),
    meta: { total: items.length, page, limit, totalPages: Math.ceil(items.length / limit) },
});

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
