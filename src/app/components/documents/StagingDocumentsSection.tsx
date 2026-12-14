'use client';

import {
    Box, Heading, Text, Flex, Icon, Spinner, VStack,
    SimpleGrid, Badge, HStack, Button, Link,
} from '@chakra-ui/react';
import { useRef, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import axios from 'axios';
import {
    PiCurrencyCircleDollar, PiUploadSimple, PiFilePdf,
    PiDownloadDuotone, PiTrash, PiClock, PiCheckCircle,
} from 'react-icons/pi';
import { toaster } from '@/components/ui/toaster';
import { useApi } from '@/hooks/useApi';
import { UserStagingDocument } from '@/types/api';

export const STAGING_CATEGORIES = [
    { value: 'CESSAO',                label: 'Cessão',                   desc: 'Contrato de cessão de crédito' },
    { value: 'HONORARIOS',            label: 'Honorários',               desc: 'Recibo ou nota de honorários advocatícios' },
    { value: 'ORIENTACAO_FINANCEIRA', label: 'Orientação Financeira',    desc: 'Documento de orientação financeira recebido' },
    { value: 'ORIENTACAO_FISCAL',     label: 'Orientação Fiscal',        desc: 'Documento de orientação fiscal recebido' },
    { value: 'COMPROVANTE',           label: 'Comprovante de Pagamento', desc: 'Comprovante de transferência ou depósito' },
    { value: 'NOTA_FISCAL',           label: 'Nota Fiscal',              desc: 'NF referente à operação' },
];

// Os mesmos limites do backend (envios do usuário)
const STAGING_MAX_BYTES = 20 * 1024 * 1024;
const STAGING_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,application/pdf,image/jpeg,image/png,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Categorias visíveis para o cliente — o restante é enviado pelo admin
const CLIENT_UPLOAD_CATEGORIES = ['COMPROVANTE'];

const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
    STAGING_CATEGORIES.map(c => [c.value, c.label])
);

export function StagingDocumentsSection() {
    const { getAccessTokenSilently } = useAuth0();
    const { data: docs, isLoading, mutate } = useApi<UserStagingDocument[]>('/api/users/me/staging-documents');
    const [pendingCategory, setPendingCategory] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    const triggerUpload = (category: string) => {
        setPendingCategory(category);
        setTimeout(() => inputRef.current?.click(), 50);
    };

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !pendingCategory) return;
        if (file.size > STAGING_MAX_BYTES) {
            toaster.create({ title: 'Arquivo muito grande.', description: 'O tamanho máximo é 20 MB.', type: 'error' });
            e.target.value = '';
            setPendingCategory('');
            return;
        }
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            const form = new FormData();
            form.append('document', file);
            form.append('category', pendingCategory);
            await axios.post(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/users/me/staging-documents`, form, {
                headers: { Authorization: `Bearer ${token}` },
            });
            toaster.create({ title: `Documento enviado em "${CATEGORY_LABEL_MAP[pendingCategory]}"!`, type: 'success' });
            mutate();
        } catch (error: any) {
            toaster.create({
                title: 'Erro ao enviar documento.',
                description: error?.response?.data?.error || 'Tente novamente.',
                type: 'error',
            });
        }
        e.target.value = '';
        setPendingCategory('');
    };

    const handleDelete = async (id: string) => {
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            await axios.delete(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/users/me/staging-documents/${id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            toaster.create({ title: 'Documento removido.', type: 'success' });
            mutate();
        } catch (err: any) {
            toaster.create({ title: err?.response?.data?.error || 'Erro ao remover.', type: 'error' });
        }
    };

    return (
        <Box>
            <HStack mb={1} align="center" gap={2}>
                <Icon as={PiCurrencyCircleDollar} color="yellow.400" boxSize={5} />
                <Heading size="md" color="gray.300">Documentos Financeiros Privados</Heading>
            </HStack>
            <Text fontSize="xs" color="gray.500" mb={4}>
                Envie aqui os documentos financeiros referentes à sua operação. Selecione o tipo correto antes de enviar.
                Após o envio, a equipe Mazzotini irá vinculá-los ao seu processo.
            </Text>

            <Text fontSize="xs" color="gray.500" mb={4}>
                Formatos aceitos: PDF, JPG, PNG, WEBP, DOC e DOCX, até 20 MB por arquivo.
            </Text>

            <input ref={inputRef} type="file" accept={STAGING_ACCEPT} style={{ display: 'none' }} onChange={handleUpload} />

            <SimpleGrid columns={{ base: 1, md: 2 }} gap={3} mb={6}>
                {STAGING_CATEGORIES.filter(cat => CLIENT_UPLOAD_CATEGORIES.includes(cat.value)).map(cat => {
                    const catDocs = docs?.filter(d => d.category === cat.value) || [];
                    const hasFiles = catDocs.length > 0;
                    return (
                        <Box
                            key={cat.value}
                            borderRadius="xl"
                            overflow="hidden"
                            border="1px solid"
                            borderColor={hasFiles ? 'brand.700' : 'gray.700'}
                            cursor="pointer"
                            onClick={() => triggerUpload(cat.value)}
                            _hover={{ borderColor: 'brand.500' }}
                            transition="all 0.15s"
                        >
                            <Flex px={4} py={3} bg="gray.800" align="center" justify="space-between">
                                <Text fontSize="sm" fontWeight="bold" color="white">{cat.label}</Text>
                                {hasFiles && (
                                    <Badge colorPalette="brand" variant="solid" size="sm">{catDocs.length}</Badge>
                                )}
                            </Flex>
                            <Flex px={4} py={3} bg="gray.900" direction="column" gap={2}>
                                <Text fontSize="xs" color="gray.500">{cat.desc}</Text>
                                <Flex align="center" gap={1} color="brand.400">
                                    <Icon as={PiUploadSimple} boxSize={3} />
                                    <Text fontSize="xs" fontWeight="medium">Clique para enviar</Text>
                                </Flex>
                            </Flex>
                        </Box>
                    );
                })}
            </SimpleGrid>

            {isLoading && <Flex justify="center" py={4}><Spinner size="sm" /></Flex>}

            {!isLoading && docs && docs.length > 0 && (() => {
                // Agrupa docs vinculados por processo
                const attached = docs.filter(d => d.status === 'ATTACHED');
                const pending  = docs.filter(d => d.status === 'PENDING');

                const byProcess = attached.reduce((acc, doc) => {
                    const key  = doc.attachedToAssetId || 'unknown';
                    const name = doc.attachedToAssetName || 'Processo';
                    if (!acc[key]) acc[key] = { name, docs: [] };
                    acc[key].docs.push(doc);
                    return acc;
                }, {} as Record<string, { name: string; docs: typeof docs }>);

                const DocRow = ({ doc }: { doc: (typeof docs)[0] }) => (
                    <Flex
                        display="flex" flexDirection="row" alignItems="center"
                        gap={3} px={4} py={3}
                        _hover={{ bg: 'whiteAlpha.50' }} transition="all 0.1s"
                        borderBottom="1px solid" borderColor="whiteAlpha.50"
                        _last={{ borderBottom: 'none' }}
                    >
                        <Icon as={PiFilePdf} color="red.400" boxSize={5} flexShrink={0} />
                        <Text flex={1} fontSize="sm" color="gray.100" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">
                            {doc.fileName}
                        </Text>
                        {doc.category && (
                            <Badge variant="subtle" colorPalette="gray" size="sm" flexShrink={0}>
                                {CATEGORY_LABEL_MAP[doc.category] || doc.category}
                            </Badge>
                        )}
                        <HStack gap={1} flexShrink={0}>
                            <Link href={doc.fileUrl} target="_blank" _hover={{ textDecoration: 'none' }}>
                                <Button size="xs" variant="ghost" colorPalette="brand">
                                    <Icon as={PiDownloadDuotone} />
                                </Button>
                            </Link>
                            {doc.status === 'PENDING' && (
                                <Button size="xs" variant="ghost" colorPalette="red" onClick={() => handleDelete(doc.id)}>
                                    <Icon as={PiTrash} />
                                </Button>
                            )}
                        </HStack>
                    </Flex>
                );

                const SectionCard = ({ color, icon, label, count, children }: {
                    color: string; icon: any; label: string; count: number; children: React.ReactNode;
                }) => (
                    <Box borderRadius="xl" overflow="hidden" border="1px solid" borderColor={`${color}.800`}>
                        <Flex px={4} py={3} bg={`${color}.700`} align="center" gap={2}>
                            <Icon as={icon} color="white" boxSize={4} />
                            <Text fontSize="sm" fontWeight="bold" color="white" flex={1}>
                                {label}
                            </Text>
                            <Badge colorPalette={color} variant="solid" size="sm">{count}</Badge>
                        </Flex>
                        <Box bg="gray.900">{children}</Box>
                    </Box>
                );

                return (
                    <VStack align="stretch" gap={3}>
                        {/* Grupos por processo */}
                        {Object.entries(byProcess).map(([assetId, group]) => (
                            <SectionCard key={assetId} color="green" icon={PiCheckCircle} label={group.name} count={group.docs.length}>
                                {group.docs.map(doc => <DocRow key={doc.id} doc={doc} />)}
                            </SectionCard>
                        ))}

                        {/* Pendentes */}
                        {pending.length > 0 && (
                            <SectionCard color="orange" icon={PiClock} label="Aguardando vinculação" count={pending.length}>
                                {pending.map(doc => <DocRow key={doc.id} doc={doc} />)}
                            </SectionCard>
                        )}
                    </VStack>
                );
            })()}

            {!isLoading && (!docs || docs.length === 0) && (
                <Text color="gray.600" fontSize="sm" textAlign="center" py={4}>
                    Nenhum documento enviado ainda. Clique em uma categoria acima para começar.
                </Text>
            )}
        </Box>
    );
}
