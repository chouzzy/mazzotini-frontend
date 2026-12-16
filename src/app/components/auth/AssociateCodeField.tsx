'use client';

import { useMemo, useState } from 'react';
import { Combobox, Field, Input, Portal, createListCollection } from '@chakra-ui/react';
import { useApi } from '@/hooks/useApi';

export interface AssociateOption {
    value: string;
    label: string;
    associateSequence?: number | null;
}

interface AssociateCodeFieldProps {
    selected: AssociateOption | null;
    onSelect: (associate: AssociateOption | null) => void;
}

/**
 * Indicação no cadastro: o cliente digita o código de 3 dígitos e vê só o associado desse código.
 * A API não manda a lista para a conta ainda não aprovada.
 */
export function AssociateCodeField({ selected, onSelect }: AssociateCodeFieldProps) {
    const [code, setCode] = useState('');
    const isComplete = /^\d{3}$/.test(code);
    const { data, isLoading, error } = useApi<AssociateOption[]>(isComplete ? `/api/users/associates?code=${code}` : null);

    // A conta aprovada que abre esta tela recebe a lista inteira, por isso o filtro
    const collection = useMemo(() => createListCollection({
        items: isComplete ? (data ?? []).filter(a => a.associateSequence === Number(code)) : [],
    }), [data, code, isComplete]);

    const emptyMessage = !isComplete ? 'Digite os 3 dígitos completos'
        : isLoading ? 'Buscando...'
        : error ? (error.message || 'Não foi possível buscar o associado')
        : 'Código não encontrado';

    return (
        <Field.Root>
            <Field.Label>Selecionar Associado</Field.Label>
            <Field.HelperText mb={1} color="gray.400" fontSize="xs">
                Digite o código completo de 3 dígitos do associado (ex: 002) para ver o nome.
            </Field.HelperText>
            <Combobox.Root
                width="100%"
                collection={collection}
                value={selected ? [selected.value] : []}
                inputValue={selected ? selected.label : code}
                onValueChange={(d) => onSelect((d.items[0] as AssociateOption | undefined) ?? null)}
                onInputValueChange={(d) => {
                    // Ao escolher, o próprio campo manda o nome do associado: ficam só os dígitos do código
                    if (!selected) return setCode(d.inputValue.replace(/\D/g, '').slice(0, 3));
                    // Apagar ou mudar o nome escolhido desfaz a escolha
                    if (d.inputValue !== selected.label) {
                        onSelect(null);
                        setCode('');
                    }
                }}
            >
                <Combobox.Control>
                    <Combobox.Input asChild autoComplete="off">
                        <Input bgColor={'gray.700'} placeholder="Digite os 3 dígitos (ex: 002)" maxLength={3} />
                    </Combobox.Input>
                    <Combobox.IndicatorGroup>
                        <Combobox.ClearTrigger />
                        <Combobox.Trigger />
                    </Combobox.IndicatorGroup>
                </Combobox.Control>
                <Portal>
                    <Combobox.Positioner>
                        <Combobox.Content>
                            <Combobox.Empty>{emptyMessage}</Combobox.Empty>
                            {collection.items.map((i) => (
                                <Combobox.Item key={i.value} item={i} _hover={{ bg: 'gray.600' }} _selected={{ bg: 'blue.600' }}>
                                    {i.label}
                                    <Combobox.ItemIndicator />
                                </Combobox.Item>
                            ))}
                        </Combobox.Content>
                    </Combobox.Positioner>
                </Portal>
            </Combobox.Root>
        </Field.Root>
    );
}
