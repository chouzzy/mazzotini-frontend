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
        asset: { id: 'a', investors: [] as { id: string; user: { id: string; name: string } }[] },
        requested: [] as string[],
    };
});

vi.mock('@/hooks/useApi', () => ({
    useApi: (endpoint: string | null) => {
        if (endpoint) api.requested.push(endpoint);
        if (endpoint === '/api/users/me') return { data: api.profile, isLoading: false };
        if (endpoint?.startsWith('/api/assets?')) return { data: api.list, isLoading: false };
        if (endpoint === '/api/assets/1') return { data: api.asset, isLoading: false };
        return { data: undefined, isLoading: false };
    },
}));
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ user: { 'https://mazzotini.awer.co/roles': ['ASSOCIATE'] } }) }));
vi.mock('next/navigation', () => ({ useParams: () => ({ legalOneId: '1' }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock('@/context/ViewModeContext', () => ({ useViewMode: () => ({ viewMode: 'associate' }) }));
vi.mock('@/app/components/assets/AssetsHeader', () => ({ AssetHeader: () => null }));
vi.mock('@/app/components/assets/AssetTabs', () => ({
    AssetTabs: ({ hideDocuments }: { hideDocuments: boolean }) => <p>{hideDocuments ? 'sem documentos' : 'com documentos'}</p>,
}));

import ProcessesPage from '@/app/processos/page';
import AssetDetailsPage from '@/app/processos/[legalOneId]/page';

const show = (page: React.ReactNode) => render(<ChakraProvider value={defaultSystem}>{page}</ChakraProvider>);

describe('créditos próprios do associado', () => {
    beforeEach(() => { api.requested = []; api.asset.investors = []; });

    it('Meus Processos mostra só o processo em que ele é o cliente', () => {
        show(<ProcessesPage />);

        // O número aparece na tabela e na lista da busca
        expect(screen.getAllByText('0000001-00.2020.8.26.0100').length).toBeGreaterThan(0);
        expect(screen.queryAllByText('0000002-00.2020.8.26.0100')).toHaveLength(0);
        expect(api.requested.find(e => e.startsWith('/api/assets?'))).toContain('limit=999');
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
