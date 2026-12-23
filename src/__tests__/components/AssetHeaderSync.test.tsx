import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

// Dados fictícios.
const axiosMock = vi.hoisted(() => ({ post: vi.fn() }));
const toasts = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('axios', () => ({ default: axiosMock }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ getAccessTokenSilently: async () => 'token-ficticio' }) }));
vi.mock('@/hooks/useApi', () => ({ useApi: () => ({ data: { role: 'OPERATOR' }, isLoading: false }) }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null, toaster: toasts }));
vi.mock('@/app/components/assets/SwitchFolderDialog', () => ({ SwitchFolderDialog: () => null }));

import { AssetHeader } from '@/app/components/assets/AssetsHeader';

const asset = { id: 'ativo-1', legalOneId: 1, processNumber: '0000001-00.2020.8.26.0100', status: 'Ativo', originalValue: 0, acquisitionValue: 0, currentValue: 0, investors: [], updates: [], documents: [] };

const onRefresh = vi.fn();
const syncAndFail = async (error: unknown) => {
    axiosMock.post.mockRejectedValue(error);
    render(<ChakraProvider value={defaultSystem}><AssetHeader asset={asset as never} onRefresh={onRefresh} /></ChakraProvider>);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Sincronizar/ })); });
    return toasts.create.mock.calls.at(-1)![0];
};

describe('AssetHeader: falha na sincronização', () => {
    beforeEach(() => { vi.clearAllMocks(); });

    it('mostra a mensagem do backend e atualiza a tela com o que já entrou', async () => {
        const message = 'Os andamentos foram sincronizados, mas não foi possível buscar os documentos.';
        expect(await syncAndFail({ response: { data: { error: message } } })).toMatchObject({ type: 'error', description: message });
        expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it('sem mensagem do backend (tempo esgotado), mantém o texto padrão', async () => {
        expect(await syncAndFail({ response: { status: 504, data: '<html></html>' } }))
            .toMatchObject({ type: 'error', description: 'Não foi possível buscar as atualizações. Tente novamente.' });
    });
});
