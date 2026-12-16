import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { AssociateCodeField, type AssociateOption } from '@/app/components/auth/AssociateCodeField';

const endpoints = vi.hoisted(() => ({ asked: [] as (string | null)[] }));

vi.mock('@/hooks/useApi', () => ({
    useApi: (endpoint: string | null) => {
        endpoints.asked.push(endpoint);
        return {
            data: endpoint === '/api/users/associates?code=009'
                ? [{ value: 'associado-1', label: '009 — Associado Exemplo', associateSequence: 9 }]
                : endpoint ? [] : undefined,
            isLoading: false,
        };
    },
}));

const onSelect = vi.fn();

function Harness() {
    const [selected, setSelected] = useState<AssociateOption | null>(null);
    return (
        <ChakraProvider value={defaultSystem}>
            <AssociateCodeField selected={selected} onSelect={(a) => { onSelect(a); setSelected(a); }} />
        </ChakraProvider>
    );
}

describe('AssociateCodeField', () => {
    beforeEach(() => {
        endpoints.asked = [];
        onSelect.mockClear();
    });

    it('só consulta com os 3 dígitos, escolhe o associado e desfaz a escolha ao apagar', async () => {
        const user = userEvent.setup();
        render(<Harness />);
        const input = screen.getByPlaceholderText(/3 dígitos/);

        await user.type(input, '00');
        expect(endpoints.asked.every(e => e === null)).toBe(true);

        await user.type(input, '9');
        await user.click(await screen.findByRole('option', { name: /Associado Exemplo/ }));
        expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ value: 'associado-1' }));
        expect(input).toHaveValue('009 — Associado Exemplo');

        await user.type(input, '{Backspace}');
        expect(onSelect).toHaveBeenLastCalledWith(null);
        expect(input).toHaveValue('');
    });

    it('avisa quando o código não existe', async () => {
        const user = userEvent.setup();
        render(<Harness />);
        await user.type(screen.getByPlaceholderText(/3 dígitos/), '123');
        expect(await screen.findByText('Código não encontrado')).toBeInTheDocument();
    });
});
