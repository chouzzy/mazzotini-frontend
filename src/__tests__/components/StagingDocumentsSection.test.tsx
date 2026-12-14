import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

// Chamadas simuladas. Dados fictícios.
const auth = vi.hoisted(() => ({ getAccessTokenSilently: vi.fn(async () => 'token-ficticio') }));
const axiosMock = vi.hoisted(() => ({ post: vi.fn(), delete: vi.fn() }));
const toasts = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => auth }));
vi.mock('@/hooks/useApi', () => ({ useApi: () => ({ data: [], isLoading: false, mutate: vi.fn() }) }));
vi.mock('axios', () => ({ default: axiosMock }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null, toaster: toasts }));

import { StagingDocumentsSection } from '@/app/components/documents/StagingDocumentsSection';

const wrap = () => render(<ChakraProvider value={defaultSystem}><StagingDocumentsSection /></ChakraProvider>);

/** Escolhe a categoria (que abre o seletor) e entrega o arquivo ao input. */
const sendFile = async (file: File) => {
    const { container } = wrap();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    vi.spyOn(input, 'click').mockImplementation(() => {});
    await act(async () => { fireEvent.click(screen.getByText('Comprovante de Pagamento')); });
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }); });
    return input;
};

const fileOfSize = (bytes: number, name = 'comprovante.pdf', type = 'application/pdf') => {
    const file = new File(['x'], name, { type });
    Object.defineProperty(file, 'size', { value: bytes });
    return file;
};

beforeEach(() => vi.clearAllMocks());

describe('StagingDocumentsSection', () => {
    it('o seletor oferece só os formatos aceitos', () => {
        const { container } = wrap();
        const accept = (container.querySelector('input[type="file"]') as HTMLInputElement).accept;
        expect(accept).toContain('.pdf');
        expect(accept).toContain('.docx');
        expect(accept).not.toContain('.xlsx');
    });

    it('arquivo acima de 20 MB é recusado antes do envio, com o motivo', async () => {
        await sendFile(fileOfSize(21 * 1024 * 1024));

        expect(axiosMock.post).not.toHaveBeenCalled();
        expect(toasts.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Arquivo muito grande.', type: 'error' }));
    });

    it('a recusa do servidor aparece com a mensagem dele', async () => {
        axiosMock.post.mockRejectedValue({ response: { status: 415, data: { error: 'Tipo de arquivo não permitido.' } } });
        await sendFile(fileOfSize(1024));

        await waitFor(() => expect(toasts.create).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'Erro ao enviar documento.', description: 'Tipo de arquivo não permitido.' }),
        ));
    });
});
