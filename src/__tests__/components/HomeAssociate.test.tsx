import React from 'react';
import { render, screen } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

// Associado fictício com dois clientes, cada um com um processo. Objetos estáveis entre renders
const api = vi.hoisted(() => {
    const row = (clientId: string, clientName: string, status: string) => ({
        clientId, clientName, clientEmail: `${clientId}@exemplo.com`, clientPicture: '',
        legalOneId: 1, processNumber: '0000001-00.2020.8.26.0100', nickname: null, otherParty: null,
        currentValue: 1000, status,
    });
    return {
        profile: { role: 'ASSOCIATE', name: 'Associado Exemplo' },
        rows: [row('cliente-1', 'Cliente Um', 'Ativo'), row('cliente-2', 'Cliente Dois', 'CLOSED')],
        investments: [] as unknown[],
        viewMode: 'associate',
        folders: { items: [], meta: { total: 0, page: 1, limit: 999, totalPages: 0 } },
    };
});

vi.mock('@/hooks/useApi', () => ({
    useApi: (endpoint: string | null) => {
        if (endpoint === '/api/users/me') return { data: api.profile, isLoading: false };
        if (endpoint === '/api/associate/processes') return { data: api.rows, isLoading: false };
        if (endpoint?.startsWith('/api/assets/folders')) return { data: api.folders, isLoading: false };
        return { data: api.investments, isLoading: false };
    },
}));
vi.mock('@/context/ViewModeContext', () => ({ useViewMode: () => ({ viewMode: api.viewMode }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import { DashboardOverview } from '@/app/components/layout/Home/DashboardOverview';

describe('Home do associado', () => {
    beforeEach(() => { api.investments = []; api.viewMode = 'associate'; });
    const renderHome = () => render(<ChakraProvider value={defaultSystem}><DashboardOverview /></ChakraProvider>);

    it('com créditos próprios, avisa e aponta para Meus Processos', () => {
        api.investments = [{ status: 'Ativo' }];
        renderHome();

        expect(screen.getByText('Seus Clientes')).toBeInTheDocument();
        expect(screen.getByText('Você também tem créditos próprios').closest('a')).toHaveAttribute('href', '/processos');
    });

    it('o aviso conta só os processos que a lista mostra', () => {
        api.investments = [{ status: 'Ativo' }, { status: 'PENDING_ENRICHMENT' }];
        renderHome();
        expect(screen.getByText(/Veja o seu processo/)).toBeInTheDocument();
    });

    it('no modo Cliente, mostra a carteira própria', () => {
        api.investments = [{ status: 'Ativo' }];
        api.viewMode = 'client';
        renderHome();

        expect(screen.getByText('Suas Pastas')).toBeInTheDocument();
        expect(screen.queryByText('Seus Clientes')).toBeNull();
        expect(screen.queryByText('Você também tem créditos próprios')).toBeNull();
    });

    it('sem créditos próprios, o modo Cliente guardado no navegador não muda a Home', () => {
        api.viewMode = 'client';
        renderHome();

        expect(screen.getByText('Seus Clientes')).toBeInTheDocument();
        expect(screen.queryByText('Você também tem créditos próprios')).toBeNull();
    });

    it('o status de cada cliente aparece pelo rótulo do cliente ("CLOSED" vira "Liquidado")', () => {
        render(<ChakraProvider value={defaultSystem}><DashboardOverview /></ChakraProvider>);

        expect(screen.getByText('Cliente Um')).toBeInTheDocument();
        expect(screen.getByText('Ativo')).toBeInTheDocument();
        expect(screen.getByText('Liquidado')).toBeInTheDocument();
        expect(screen.queryByText('CLOSED')).toBeNull();
        expect(screen.queryByText('Encerrado')).toBeNull();
    });
});
