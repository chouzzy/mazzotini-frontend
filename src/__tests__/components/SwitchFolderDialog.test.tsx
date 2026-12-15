import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

const axiosMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const toasts = vi.hoisted(() => ({ create: vi.fn() }));
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('axios', () => ({ default: axiosMock }));
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ getAccessTokenSilently: async () => 'token-ficticio' }) }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null, toaster: toasts }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import { SwitchFolderDialog } from '@/app/components/assets/SwitchFolderDialog';

// Pastas fictícias com o mesmo número
const OPTIONS = [
    { legalOneId: 100, folder: 'Proc-0000100', legalOneType: 'Lawsuit', active: false, status: 'Arquivado', terminationDate: '2025-05-26T00:00:00Z', isCurrent: true, inPortal: true },
    { legalOneId: 200, folder: 'Proc-0000200', legalOneType: 'Lawsuit', active: true, status: 'Suspenso', terminationDate: null, isCurrent: false, inPortal: false },
    { legalOneId: 300, folder: 'Proc-0000300', legalOneType: 'Lawsuit', active: true, terminationDate: null, isCurrent: false, inPortal: true },
];
const PREVIEW = {
    dryRun: true,
    processNumber: '0000001-00.2020.8.26.0100',
    from: { legalOneId: 100, folder: 'Proc-0000100' },
    to: { legalOneId: 200, folder: 'Proc-0000200', active: true },
    kept: { investments: 2, updates: 5, documents: 3, calculationLogs: 4, hasCalculation: true },
    newClients: ['Cliente Novo', 'Advogado Fictício'],
    candidates: [
        { contactId: 2, name: 'Cliente Novo', position: 'Exequente', type: 'Customer' },
        { contactId: 5, name: 'Advogado Fictício', position: null, type: 'Customer' },
    ],
    excluded: 0,
};

const open = () => {
    const onClose = vi.fn();
    render(<ChakraProvider value={defaultSystem}><SwitchFolderDialog open onClose={onClose} legalOneId={100} /></ChakraProvider>);
    return { onClose };
};

describe('SwitchFolderDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        axiosMock.get.mockResolvedValue({ data: { processNumber: PREVIEW.processNumber, options: OPTIONS } });
    });

    it('mostra a pasta atual e as outras, com a situação, e bloqueia a que já está no portal', async () => {
        open();

        expect(await screen.findByText(/Pasta atual:/)).toHaveTextContent('Proc-0000100 (Arquivado)');
        const ativa = screen.getByRole('button', { name: /Proc-0000200/ });
        expect(ativa).toHaveTextContent('Suspenso');
        expect(ativa).not.toBeDisabled();
        expect(screen.getByRole('button', { name: /Proc-0000300/ })).toBeDisabled();
        // sem a situação na resposta (backend anterior), vale ativa ou não
        expect(screen.getByRole('button', { name: /Proc-0000300/ })).toHaveTextContent('Ativo');
        expect(screen.getByRole('button', { name: 'Ver o que muda' })).toBeDisabled();
    });

    it('sem situação conhecida no Legal One, não diz que a pasta está baixada', async () => {
        axiosMock.get.mockResolvedValue({ data: {
            processNumber: PREVIEW.processNumber,
            options: OPTIONS.map(o => (o.legalOneId === 200 ? { ...o, active: false, status: null } : o)),
        } });
        open();
        const pasta = await screen.findByRole('button', { name: /Proc-0000200/ });
        expect(pasta).toHaveTextContent('Situação não informada');

        fireEvent.click(pasta);
        axiosMock.post.mockResolvedValueOnce({ data: { ...PREVIEW, to: { ...PREVIEW.to, active: false } } });
        fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
        expect(await screen.findByText(/sem situação informada no Legal One/)).toBeInTheDocument();
        expect(screen.queryByText(/baixada ou arquivada/)).not.toBeInTheDocument();
    });

    it('só troca depois da prévia, e vai para o endereço novo do processo', async () => {
        const { onClose } = open();
        fireEvent.click(await screen.findByRole('button', { name: /Proc-0000200/ }));
        axiosMock.post.mockResolvedValueOnce({ data: PREVIEW });
        fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));

        expect(await screen.findByText(/Continuam no processo: 2 cliente\(s\), 5 andamento\(s\), 3 documento\(s\), o cálculo e 4 registro/)).toBeInTheDocument();
        expect(screen.getByRole('checkbox', { name: 'Cliente Novo (Exequente)' })).toBeChecked();
        expect(screen.getByRole('checkbox', { name: 'Advogado Fictício' })).toBeChecked();
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
        expect(axiosMock.post.mock.calls[0][1]).toEqual({ targetLegalOneId: 200, dryRun: true });

        axiosMock.post.mockResolvedValueOnce({ data: { ...PREVIEW, dryRun: false } });
        fireEvent.click(screen.getByRole('button', { name: 'Trocar pasta' }));

        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/processos/200'));
        expect(axiosMock.post.mock.calls[1][0]).toMatch(/\/api\/assets\/100\/switch-folder$/);
        expect(axiosMock.post.mock.calls[1][1]).toEqual({ targetLegalOneId: 200 });
        expect(onClose).toHaveBeenCalled();
        expect(toasts.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
    });

    it('o envolvido desmarcado vai na lista dos que ficam de fora', async () => {
        open();
        fireEvent.click(await screen.findByRole('button', { name: /Proc-0000200/ }));
        axiosMock.post.mockResolvedValueOnce({ data: PREVIEW });
        fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));

        const advogado = await screen.findByRole('checkbox', { name: 'Advogado Fictício' });
        fireEvent.click(advogado);
        await waitFor(() => expect(advogado).not.toBeChecked());

        axiosMock.post.mockResolvedValueOnce({ data: { ...PREVIEW, dryRun: false, newClients: ['Cliente Novo'], excluded: 1 } });
        fireEvent.click(screen.getByRole('button', { name: 'Trocar pasta' }));

        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/processos/200'));
        expect(axiosMock.post.mock.calls[1][1]).toEqual({ targetLegalOneId: 200, excludeContactIds: [5] });
    });

    it('com o servidor antigo, sem a lista de envolvidos, mostra os nomes como antes', async () => {
        open();
        fireEvent.click(await screen.findByRole('button', { name: /Proc-0000200/ }));
        const { candidates, excluded, ...antigo } = PREVIEW;
        axiosMock.post.mockResolvedValueOnce({ data: { ...antigo, newClients: ['Cliente Novo'] } });
        fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));

        expect(await screen.findByText(/Entram como clientes, sem associado: Cliente Novo/)).toBeInTheDocument();
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('a recusa do servidor aparece e nada muda de endereço', async () => {
        open();
        fireEvent.click(await screen.findByRole('button', { name: /Proc-0000200/ }));
        axiosMock.post.mockResolvedValueOnce({ data: PREVIEW });
        fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
        await screen.findByText(/Continuam no processo/);

        axiosMock.post.mockRejectedValueOnce({ response: { data: { error: 'Essa pasta já está no portal como outro processo.' } } });
        fireEvent.click(screen.getByRole('button', { name: 'Trocar pasta' }));

        await waitFor(() => expect(toasts.create).toHaveBeenCalledWith(expect.objectContaining({
            type: 'error', description: 'Essa pasta já está no portal como outro processo.',
        })));
        expect(router.replace).not.toHaveBeenCalled();
    });
});
