import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect } from 'vitest';

// Dados fictícios.
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ getAccessTokenSilently: vi.fn(async () => 'token-ficticio') }) }));
vi.mock('@/hooks/useApi', () => ({ useApi: () => ({ data: { id: 'cliente-1', role: 'INVESTOR' }, isLoading: false }) }));
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null, toaster: { create: vi.fn() } }));

import { DocumentsTab } from '@/app/components/assets/tabs/DocumentsTab';

describe('DocumentsTab', () => {
    // A lista só mostra as categorias que conhece: sem "Diversos" nela, o documento contaria no
    // total da seção e não apareceria em lugar nenhum
    it('o cliente encontra o documento marcado com #Diversos', async () => {
        const doc = {
            id: 'doc-1', name: 'Relatório anual.pdf', url: '', section: 'PRIVADO_FINANCEIRO', category: 'DIVERSOS',
            sourceType: 'LEGAL_ONE', legalOneDocumentId: 123, investorUserId: 'cliente-1', createdAt: '2026-01-15T00:00:00.000Z',
        };
        const asset = { id: 'ativo-1', legalOneId: 1, documents: [doc], investors: [] };
        render(
            <ChakraProvider value={defaultSystem}>
                <DocumentsTab asset={asset as never} onRefresh={vi.fn()} />
            </ChakraProvider>,
        );

        const trigger = screen.getByRole('button', { name: /^Diversos/ });
        expect(trigger.textContent).toBe('Diversos1');

        await act(async () => { fireEvent.click(trigger); });
        expect(screen.getByText('Relatório anual.pdf')).toBeTruthy();
    });
});
