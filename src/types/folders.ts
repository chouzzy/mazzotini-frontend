export interface FolderAsset {
    id: string;
    legalOneId: number;
    processNumber: string;
    nickname?: string;
    originalCreditor: string;
    currentValue: number;
    status: string;
    legalOneType?: string;
    /** Fora de admin e operador: o nome do próprio usuário, ou 'N/A' quando o crédito não é dele. */
    mainInvestorName?: string | null;
    investedValue?: number;
}

export interface ProcessFolder {
    id: string;
    folderCode: string;
    description: string;
    totalAcquisition: number;
    totalCurrent: number;
    assets: FolderAsset[];
}

export interface PaginatedFoldersResponse {
    items: ProcessFolder[];
    meta: { total: number; page: number; limit: number; totalPages: number };
}
