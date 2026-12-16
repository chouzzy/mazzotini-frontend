import React from 'react';
import { render, screen } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

// Associado fictício (user-1) com um crédito próprio, e o processo de um cliente dele na mesma resposta
const api = vi.hoisted(() => {
    const row = (id: string, processNumber: string, investorId: string | null) => ({
        id, processNumber, investorId, legalOneId: 1, nickname: null, originalCreditor: 'Credor', currentValue: 1000, status: 'Ativo', legalOneType: 'Lawsuit',
    });
    return {
        profile: { id: 'user-1', role: 'ASSOCIATE', name: 'Associado Exemplo' },
        list: {
            items: [row('a', '0000001-00.2020.8.26.0100', 'user-1'), row('b', '0000002-00.2020.8.26.0100', null)],
            meta: { total: 2, page: 1, limit: 999, totalPages: 1 },
        },
        folders: {
            items: [{
                id: 'p', folderCode: 'Proc - 0000001', description: 'Caso Exemplo', totalAcquisition: 0, totalCurrent: 6000,
                assets: [
                    { ...row('a', '0000001-00.2020.8.26.0100', null), mainInvestorName: 'Associado Exemplo' },
                    { ...row('b', '0000002-00.2020.8.26.0100', null), currentValue: 5000, mainInvestorName: 'N/A' },
                ],
            }, {
                id: 'q', folderCode: 'Proc - 0000002', description: 'Caso do Cliente', totalAcquisition: 0, totalCurrent: 5000,
                assets: [{ ...row('c', '0000003-00.2020.8.26.0100', null), mainInvestorName: 'N/A' }],
            }],
            meta: { total: 2, page: 1, limit: 999, totalPages: 1 },
        },
        tokenRoles: ['ASSOCIATE'],
        asset: { id: 'a', investors: [] as { id: string; user: { id: string; name: string } }[] },
        requested: [] as string[],
    };
});

vi.mock('@/hooks/useApi', () => ({
    useApi: (endpoint: string | null) => {
        if (endpoint) api.requested.push(endpoint);
        if (endpoint === '/api/users/me') return { data: api.profile, isLoading: false };
        if (endpoint?.startsWith('/api/assets?')) return { data: api.list, isLoading: false };
        if (endpoint?.startsWith('/api/assets/folders')) return { data: api.folders, isLoading: false };
        if (endpoint === '/api/assets/1') return { data: api.asset, isLoading: false };
        return { data: undefined, isLoading: false };
    },
}));
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ user: { 'https://mazzotini.awer.co/roles': api.tokenRoles }, getAccessTokenSilently: vi.fn() }) }));
vi.mock('next/navigation', () => ({ useParams: () => ({ legalOneId: '1' }) }));
vi.mock('@/app/components/auth/AuthenticationGuard', () => ({ AuthenticationGuard: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/app/components/dashboard/AssetsToolbar', () => ({
    AssetsToolbar: ({ showInternalStatuses }: { showInternalStatuses?: boolean }) => <p>{showInternalStatuses ? 'filtros internos' : 'filtros do cliente'}</p>,
}));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock('@/context/ViewModeContext', () => ({ useViewMode: () => ({ viewMode: 'associate' }) }));
vi.mock('@/app/components/assets/AssetsHeader', () => ({ AssetHeader: () => null }));
vi.mock('@/app/components/assets/AssetTabs', () => ({
    AssetTabs: ({ hideDocuments }: { hideDocuments: boolean }) => <p>{hideDocuments ? 'sem documentos' : 'com documentos'}</p>,
}));

import ProcessesPage from '@/app/processos/page';
import AssetDetailsPage from '@/app/processos/[legalOneId]/page';
import FoldersPage from '@/app/pastas/page';
import DashboardPage from '@/app/dashboard/page';

const show = (page: React.ReactNode) => render(<ChakraProvider value={defaultSystem}>{page}</ChakraProvider>);

describe('créditos próprios do associado', () => {
    beforeEach(() => { 
        api.requested = []; api.asset.investors = []; api.profile.role = 'ASSOCIATE'; api.tokenRoles = ['ASSOCIATE'];
    });

    it('Meus Processos mostra só o processo em que ele é o cliente', () => {
        show(<ProcessesPage />);

        expect(screen.getAllByText('0000001-00.2020.8.26.0100').length).toBeGreaterThan(0);
        expect(screen.queryAllByText('0000002-00.2020.8.26.0100')).toHaveLength(0);
        expect(api.requested.find(e => e.startsWith('/api/assets?'))).toContain('limit=999');
    });

    it('com o cadastro gravado como cliente e o token de associado, a lista também é só dele', () => {
        api.profile.role = 'INVESTOR';
        show(<ProcessesPage />);
        expect(screen.getAllByText('0000001-00.2020.8.26.0100').length).toBeGreaterThan(0);
        expect(screen.queryAllByText('0000002-00.2020.8.26.0100')).toHaveLength(0);
    });

    it('o painel mostra só o processo dele', () => {
        show(<DashboardPage />);
        expect(screen.getAllByText(/0000001-00/).length).toBeGreaterThan(0);
        expect(screen.queryAllByText(/0000002-00/)).toHaveLength(0);
    });

    it('as pastas são só as dele, com o total refeito', () => {
        show(<FoldersPage />);
        expect(screen.getByText('Proc - 0000001')).toBeInTheDocument();
        expect(screen.queryByText('Proc - 0000002')).toBeNull();
        expect(screen.getAllByText(/1\.000,00/).length).toBeGreaterThan(0);
        expect(screen.queryByText(/6\.000,00/)).toBeNull();
    });

    it('os filtros internos do Legal One são só do escritório', () => {
        api.profile.role = 'INVESTOR';
        api.tokenRoles = ['INVESTOR'];
        const { unmount } = show(<ProcessesPage />);
        expect(screen.getByText('filtros do cliente')).toBeInTheDocument();
        // O cliente comum continua com a paginação do servidor
        expect(api.requested.find(e => e.startsWith('/api/assets?'))).toContain('limit=10&');
        unmount();

        api.profile.role = 'OPERATOR';
        api.tokenRoles = ['OPERATOR'];
        show(<ProcessesPage />);
        expect(screen.getByText('filtros internos')).toBeInTheDocument();
    });

    it('a seção do associado aparece no processo dele sem trocar de modo', () => {
        api.asset.investors = [{ id: 'inv-1', user: { id: 'user-1', name: 'Associado Exemplo' } }];
        show(<AssetDetailsPage />);
        expect(screen.getByText(/associado neste processo/i)).toBeInTheDocument();
    });

    it('a aba Documentos aparece no processo dele', () => {
        api.asset.investors = [{ id: 'inv-1', user: { id: 'user-1', name: 'Associado Exemplo' } }];
        show(<AssetDetailsPage />);
        expect(screen.getByText('com documentos')).toBeInTheDocument();
    });

    it('a aba Documentos continua escondida no processo de um cliente', () => {
        api.asset.investors = [{ id: 'inv-2', user: { id: 'user-2', name: 'Cliente Exemplo' } }];
        show(<AssetDetailsPage />);
        expect(screen.getByText('sem documentos')).toBeInTheDocument();
    });
});
