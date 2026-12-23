import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import axios from 'axios';

// Dados fictícios.
const profile = vi.hoisted(() => ({ role: 'INVESTOR' }));
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => ({ getAccessTokenSilently: vi.fn(async () => 'token-ficticio') }) }));
vi.mock('@/hooks/useApi', () => ({ useApi: () => ({ data: { id: 'usuario-1', role: profile.role }, isLoading: false }) }));
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn(async () => ({ data: {} })), delete: vi.fn() } }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null, toaster: { create: vi.fn() } }));

import { DocumentsTab } from '@/app/components/assets/tabs/DocumentsTab';
import { toaster } from '@/components/ui/toaster';

const privateDoc = (category: string) => ({
    id: `doc-${category}`, name: 'Relatório anual.pdf', url: '', section: 'PRIVADO_FINANCEIRO', category,
    sourceType: 'LEGAL_ONE', legalOneDocumentId: 123, investorUserId: 'cliente-1', createdAt: '2026-01-15T00:00:00.000Z',
});

const renderTab = (documents: unknown[], onRefresh = vi.fn()) => {
    const asset = { id: 'ativo-1', legalOneId: 1, documents, investors: [{ user: { id: 'cliente-1', name: 'Cliente Fictício' } }] };
    return render(
        <ChakraProvider value={defaultSystem}>
            <DocumentsTab asset={asset as never} onRefresh={onRefresh} />
        </ChakraProvider>,
    );
};

const openDiversos = async () => {
    const trigger = screen.getByRole('button', { name: /^Diversos/ });
    await act(async () => { fireEvent.click(trigger); });
    return trigger;
};

describe('DocumentsTab', () => {
    beforeEach(() => { vi.clearAllMocks(); profile.role = 'INVESTOR'; });

    // A lista só mostra as categorias que conhece: sem "Diversos" nela, o documento contaria no
    // total da seção e não apareceria em lugar nenhum
    it('o cliente encontra o documento marcado com #Diversos', async () => {
        renderTab([privateDoc('DIVERSOS')]);
        const trigger = await openDiversos();
        expect(trigger.textContent).toBe('Diversos1');
        expect(screen.getByText('Relatório anual.pdf')).toBeTruthy();
    });

    it('documento privado de tipo que a tela não conhece aparece em Diversos, em vez de sumir', async () => {
        renderTab([privateDoc('Documento / Guia'), privateDoc('COMPROVANTE')]);
        const trigger = await openDiversos();
        expect(trigger.textContent).toBe('Diversos1');
        expect(screen.getByRole('button', { name: /^Comprovantes/ }).textContent).toBe('Comprovantes1');
    });

    it('o escritório escolhe o cliente e envia um arquivo em Diversos', async () => {
        profile.role = 'ADMIN';
        const onRefresh = vi.fn();
        const { container } = renderTab([privateDoc('DIVERSOS')], onRefresh);
        expect(screen.queryByRole('button', { name: /^Diversos/ })).toBeNull();

        const trigger = screen.getByText('Selecionar cliente...').closest('[data-part="trigger"]')!;
        await act(async () => { fireEvent.click(trigger); });
        const option = screen.getAllByRole('option').find(o => o.getAttribute('data-part') === 'item' && /Cliente Fictício/.test(o.textContent ?? ''))!;
        await act(async () => { fireEvent.click(option); });

        await openDiversos();
        expect(screen.getByText('Enviar em Diversos')).toBeTruthy();
        const input = container.querySelector<HTMLInputElement>('#upload-priv-DIVERSOS-cliente-1')!;
        const file = new File(['conteúdo'], 'relatorio.pdf', { type: 'application/pdf' });
        await act(async () => { fireEvent.change(input, { target: { files: [file] } }); });

        await waitFor(() => expect(onRefresh).toHaveBeenCalled());
        const [url, form] = vi.mocked(axios.post).mock.calls[0] as unknown as [string, FormData];
        expect(url).toMatch(/\/api\/assets\/1\/documents$/);
        expect(form.get('section')).toBe('PRIVADO_FINANCEIRO');
        expect(form.get('category')).toBe('DIVERSOS');
        expect(form.get('investorUserId')).toBe('cliente-1');
    });

    describe('download', () => {
        const legalDoc = (id: string) => ({ ...privateDoc('OUTRO'), id, name: `${id}.pdf`, section: 'JURIDICO' });

        it('mostra a mensagem do backend quando o arquivo não vem', async () => {
            const message = 'O arquivo está temporariamente indisponível. Aguarde um minuto e tente de novo.';
            vi.mocked(axios.get).mockRejectedValueOnce({ response: { status: 503, data: { error: message } } });
            renderTab([legalDoc('doc-1')]);
            await act(async () => { fireEvent.click(screen.getAllByRole('button')[0]); });
            expect(toaster.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', description: message }));
        });

        // O link pode demorar: cada botão fica travado até o dele chegar, sem soltar os outros
        it('dois downloads ao mesmo tempo carregam cada um no seu botão', async () => {
            vi.spyOn(window, 'open').mockImplementation(() => null);
            const answers: Array<(res: unknown) => void> = [];
            vi.mocked(axios.get).mockImplementation(() => new Promise(resolve => { answers.push(resolve); }));
            renderTab([legalDoc('doc-1'), legalDoc('doc-2')]);
            const [first, second] = screen.getAllByRole('button');
            await act(async () => { fireEvent.click(first); });
            await act(async () => { fireEvent.click(second); });
            await act(async () => { fireEvent.click(first); });
            expect(axios.get).toHaveBeenCalledTimes(2);

            await act(async () => { answers[0]({ data: { url: 'https://exemplo.com/1.pdf' } }); });
            expect(window.open).toHaveBeenCalledWith('https://exemplo.com/1.pdf', '_blank', 'noopener,noreferrer');
            expect(first).toBeEnabled();
            expect(second).toBeDisabled();
        });
    });
});
