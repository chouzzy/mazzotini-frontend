import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

// Respostas simuladas do backend. Dados fictícios.
const axiosMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
const toasts = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('axios', () => ({ default: axiosMock }));
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ getAccessTokenSilently: async () => 'token-ficticio' }) }));
vi.mock('@/hooks/useApi', () => ({
    useApi: (endpoint: string | null) => ({ data: endpoint === '/api/users/me' ? { role: 'ADMIN' } : undefined, isLoading: false, mutate: vi.fn() }),
}));
vi.mock('@/app/components/auth/AuthenticationGuard', () => ({ AuthenticationGuard: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null, toaster: toasts }));

import ConfiguracoesPage from '@/app/configuracoes/page';

const result = (over = {}) => ({
    documentsImported: 3, documentsSkipped: 4, errors: [], skipReasons: {}, pending: [], importedWithoutProcess: 0, ...over,
});
const syncStatus = (status: string, over = {}) => ({ status, startedAt: null, finishedAt: null, lastResult: null, lastError: null, ...over });
const FINISHED_AT = '2026-12-23T15:30:00.000Z';

/** A resposta da consulta do andamento da sincronização; a da vinculação fica sempre parada. */
let nextStatus: () => Promise<unknown>;
const syncCalls = () => axiosMock.get.mock.calls.filter(([url]) => String(url).endsWith('/sync-fee-contracts/status')).length;
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const openPage = async () => {
    render(<ChakraProvider value={defaultSystem}><ConfiguracoesPage /></ChakraProvider>);
    await tick(0);
};
const titles = () => toasts.create.mock.calls.map(([t]) => t.title);
// Carregando, o botão troca o texto pelo spinner e deixa de ser encontrado pelo nome
const syncButton = () => screen.queryByRole('button', { name: /Sincronizar documentos agora/ });

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    axiosMock.get.mockImplementation((url: string) => url.endsWith('/sync-fee-contracts/status')
        ? nextStatus().then(data => ({ data }))
        : Promise.resolve({ data: { status: 'idle' } }));
});
afterEach(() => { vi.useRealTimers(); });

describe('Configurações: sincronização dos documentos dos contratos', () => {
    it('ao abrir, mostra quando terminou a última e avisa que a lista foi cortada', async () => {
        const repeated = 'Doc 26 (#HO, pasta 0000001): sem cadastro no portal: Cliente Fictício';
        nextStatus = async () => syncStatus('completed', {
            finishedAt: FINISHED_AT,
            lastResult: result({ skipReasons: { 'sem cadastro no portal': 3, 'sem CPF/CNPJ': 2 }, pending: [repeated, repeated] }),
        });
        await openPage();

        expect(screen.getByText(/Última sincronização: 23\/12\/2026, 12:30:00/)).toBeInTheDocument();
        expect(screen.getByText('Mostrando 2 de 5')).toBeInTheDocument();
        expect(screen.getAllByText(repeated)).toHaveLength(2);
    });

    it('com a lista completa, não fala em corte', async () => {
        nextStatus = async () => syncStatus('completed', {
            finishedAt: FINISHED_AT, lastResult: result({ skipReasons: { 'sem CPF/CNPJ': 1 }, pending: ['Doc 27 (#HO, pasta 0000001): sem CPF/CNPJ: Fulano'] }),
        });
        await openPage();

        expect(screen.queryByText(/^Mostrando/)).toBeNull();
    });

    it('ao abrir depois de uma falha, mostra o motivo e de quando é o resultado', async () => {
        nextStatus = async () => syncStatus('error', { finishedAt: FINISHED_AT, lastError: 'O Legal One não respondeu.', lastResult: result() });
        await openPage();

        expect(screen.getByText(/falhou em 23\/12\/2026, 12:30:00\. O Legal One não respondeu\. O resultado abaixo e os totais são da anterior\./)).toBeInTheDocument();
    });

    it('servidor reiniciado no meio: para de acompanhar e avisa que foi interrompida', async () => {
        nextStatus = async () => syncStatus('running');
        await openPage();
        expect(syncButton()).toBeNull();

        nextStatus = async () => syncStatus('idle');
        await tick(3000);
        expect(titles()).toEqual(['A sincronização foi interrompida.']);
        expect(syncButton()).toBeEnabled();

        const calls = syncCalls();
        await tick(9000);
        expect(syncCalls()).toBe(calls);
    });

    it('avisa uma vez depois de dez consultas com falha e segue acompanhando', async () => {
        nextStatus = async () => syncStatus('running');
        await openPage();

        nextStatus = async () => { throw new Error('rede'); };
        await tick(27000);
        expect(toasts.create).not.toHaveBeenCalled();
        await tick(9000);
        expect(titles()).toEqual(['Sem resposta do servidor.']);

        nextStatus = async () => syncStatus('completed', { finishedAt: FINISHED_AT, lastResult: result() });
        await tick(3000);
        expect(titles()).toEqual(['Sem resposta do servidor.', 'Sincronização concluída!']);
    });

    it('não faz outra consulta enquanto a anterior não responde', async () => {
        nextStatus = async () => syncStatus('running');
        await openPage();
        const before = syncCalls();

        let answer!: (data: unknown) => void;
        nextStatus = () => new Promise(resolve => { answer = resolve; });
        await tick(12000);
        expect(syncCalls()).toBe(before + 1);

        await act(async () => { answer(syncStatus('running')); });
        await tick(3000);
        expect(syncCalls()).toBe(before + 2);
    });

    it('o botão inicia a sincronização e mostra o resultado no fim', async () => {
        nextStatus = async () => syncStatus('idle');
        await openPage();
        axiosMock.post.mockResolvedValue({ data: syncStatus('running') });
        const button = syncButton()!;
        await act(async () => { fireEvent.click(button); });
        expect(button).toBeDisabled();

        nextStatus = async () => syncStatus('completed', { finishedAt: FINISHED_AT, lastResult: result({ errors: ['Doc 24 (#Nfs-e, pasta 0000001): erro 429'] }) });
        await tick(3000);
        expect(screen.getByText('3 importados')).toBeInTheDocument();
        expect(screen.getByText('Doc 24 (#Nfs-e, pasta 0000001): erro 429')).toBeInTheDocument();
        expect(syncButton()).toBeEnabled();
    });
});
