// /src/app/components/management/ApprovalDialog.tsx
'use client';

import {
    Dialog,
    Button,
    VStack,
    Spinner,
    Text,
    Stack,
    Heading,
    Flex,
    Box,
    SimpleGrid,
    Icon,
    Link,
    Avatar,
    Textarea,
    Field,
} from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import axios from 'axios';
import { UserProfile } from '@/types';
import { PiCheckCircle, PiXCircle, PiDownloadDuotone, PiX, PiScalesDuotone } from 'react-icons/pi';
import { maskCEP, maskCPFOrCNPJ, maskPhone } from '@/utils/masks';
import { toaster } from '@/components/ui/toaster';
import { ShadowCandidatesSection } from './ShadowCandidatesSection';

interface ApprovalDialogProps {
    user: UserProfile | null;
    isOpen: boolean;
    onClose: () => void;
    onUpdateSuccess: () => void;
}

// Componente para exibir um campo de informação
const ProfileField = ({ label, value }: { label: string, value?: string | null }) => {
    if (!value) return null;
    return (
        <Box>
            <Text fontSize="sm" color="gray.400">{label}</Text>
            <Text fontWeight="medium">{value}</Text>
        </Box>
    );
};

interface InvestmentPreview {
    asset?: {
        [key: string]: unknown;
        processNumber?: string;
        nickname?: string;
        origemProcesso?: string;
    };
}

export function ApprovalDialog({ user, isOpen, onClose, onUpdateSuccess }: ApprovalDialogProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [rejectionReason, setRejectionReason] = useState('');
    const [shadowUserIds, setShadowUserIds] = useState<string[]>([]);
    // Mensagem da API quando outra conta aprovada tem o mesmo CPF/CNPJ: aprovar passa a ser uma confirmação
    const [sharedDocumentNotice, setSharedDocumentNotice] = useState<string | null>(null);
    const { getAccessTokenSilently } = useAuth0();

    // A escolha dos cadastros de nome parecido vale só para o usuário aberto.
    useEffect(() => { setShadowUserIds([]); setSharedDocumentNotice(null); }, [user?.id, user?.cpfOrCnpj, isOpen]);

    const handleApprove = async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            const { data } = await axios.patch<{ merged?: unknown[]; legalOneWarnings?: string[] }>(
                `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${user.id}/approve`,
                {
                    shadowUserIds,
                    // O documento conferido nesta tela: se o cadastro mudou depois, a API não aprova
                    reviewedDocument: user.cpfOrCnpj ?? '',
                    confirmSharedDocument: sharedDocumentNotice !== null,
                },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const mergedCount = data?.merged?.length ?? 0;
            const mergedNote = mergedCount
                ? ` ${mergedCount === 1 ? '1 cadastro importado do Legal One foi juntado' : `${mergedCount} cadastros importados do Legal One foram juntados`} à conta.`
                : '';
            toaster.create({ title: "Perfil Aprovado!", description: `${user.name} agora tem acesso à plataforma.${mergedNote}`, type: "success" });
            // E-mail, telefone ou endereço que o Legal One recusou: a aprovação seguiu, mas o contato lá ficou sem eles
            const warnings = data?.legalOneWarnings ?? [];
            if (warnings.length) {
                toaster.create({
                    title: "Confira o contato no Legal One",
                    description: `O Legal One recusou: ${warnings.join('; ')}. Corrija direto lá.`,
                    type: "warning",
                    duration: 15000,
                });
            }
            onUpdateSuccess();
        } catch (error: any) {
            if (error.response?.data?.code === 'DOCUMENT_IN_USE') {
                setSharedDocumentNotice(error.response.data.error);
                return;
            }
            toaster.create({ title: "Erro ao Aprovar", description: error.response?.data?.error || "Tente novamente.", type: "error" });
        } finally {
            setIsLoading(false);
        }
    };

    const handleReject = async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            await axios.patch(
                `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${user.id}/reject`,
                { reason: rejectionReason || undefined },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toaster.create({ title: "Perfil Rejeitado", description: `O perfil de ${user.name} foi rejeitado.`, type: "success" });
            onUpdateSuccess();
        } catch (error: any) {
            toaster.create({ title: "Erro ao Rejeitar", description: error.response?.data?.error || "Tente novamente.", type: "error" });
        } finally {
            setIsLoading(false);
        }
    };

    if (!user) return null;

    // Formata os dados para exibição
    const birthDate = user.birthDate ? new Date(user.birthDate).toLocaleDateString('pt-BR') : 'N/A';
    const contact = `${maskPhone(user.cellPhone || '')} (${user.contactPreference})`;

    return (
        <Dialog.Root open={isOpen} onOpenChange={(details) => !details.open && onClose()} size="xl">

            <Dialog.Backdrop />
            <Dialog.Positioner>
                <Dialog.Content bg="gray.800" maxW={{ base: '95vw', md: '2xl' }}>
                    <Dialog.Header>
                        <Dialog.CloseTrigger asChild>
                            <Button variant="solid" colorPalette="gray" size="sm"><PiX /></Button>
                        </Dialog.CloseTrigger>
                    </Dialog.Header>
                    <Dialog.Body>
                        <VStack gap={6} align="stretch">

                            {/* Destaque do Perfil (Foto e Nome) */}
                            <Flex align="center" gap={3} flexDir="column" w="100%" pb={4} borderBottom="1px solid" borderColor="gray.700">
                                <Avatar.Root size="2xl" boxSize={28}>
                                    <Avatar.Fallback name={user.name} />
                                    {/* Sem foto, ficam as iniciais, geradas aqui mesmo */}
                                    <Avatar.Image src={user.profilePictureUrl || undefined} />
                                </Avatar.Root>
                                <VStack gap={0} align="center">
                                    <Heading size="md">{user.name}</Heading>
                                    <Text color="gray.400" fontSize="sm">{user.email}</Text>
                                </VStack>
                            </Flex>

                            {/* Bloco de Dados Pessoais */}
                            <Box>
                                <Heading size="sm" mb={4} color="brand.500">Dados Pessoais</Heading>
                                <SimpleGrid columns={{ base: 1, md: 3 }} gap={4} p={4} bg="gray.900" borderRadius="md" w='100%'>
                                    <ProfileField label="Nome Completo" value={user.name} />
                                    <ProfileField label="CPF/CNPJ" value={maskCPFOrCNPJ(user.cpfOrCnpj || '')} />
                                    <ProfileField label="RG" value={user.rg} />
                                    <ProfileField label="Data Nasc." value={birthDate} />
                                    <ProfileField label="Profissão" value={user.profession} />
                                    <ProfileField label="Nacionalidade" value={user.nationality} />
                                    <ProfileField label="Estado Civil" value={user.maritalStatus} />
                                    <ProfileField label="Indicação (Associado)" value={user.referredBy?.name || user.indication} />
                                </SimpleGrid>
                            </Box>

                            {/* Bloco de Contato */}
                            <Box>
                                <Heading size="sm" mb={4} color="brand.500">Contato</Heading>
                                <SimpleGrid columns={{ base: 1, md: 3 }} gap={4} p={4} bg="gray.900" borderRadius="md">
                                    <ProfileField label="Celular" value={contact} />
                                    <ProfileField label="Tel. Fixo" value={maskPhone(user.phone || '')} />
                                    <ProfileField label="E-mail Secundário" value={user.infoEmail} />
                                </SimpleGrid>
                            </Box>

                            {/* Bloco de Endereços */}
                            <Box>
                                <Heading size="sm" mb={4} color="brand.500">Endereços</Heading>
                                <Stack direction={{ base: 'column', md: 'row' }} gap={4} p={4} bg="gray.900" borderRadius="md">
                                    <VStack align="stretch" flex={1}>
                                        <Text fontWeight="bold" fontSize="sm" color="gray.300">Residencial</Text>
                                        <ProfileField label="Endereço" value={`${user.residentialStreet}, ${user.residentialNumber}`} />
                                        <ProfileField label="Bairro" value={user.residentialNeighborhood} />
                                        <ProfileField label="Cidade/Estado" value={`${user.residentialCity}/${user.residentialState}`} />
                                        <ProfileField label="CEP" value={maskCEP(user.residentialCep || '')} />
                                    </VStack>
                                    {user.commercialCep && (
                                        <VStack align="stretch" flex={1}>
                                            <Text fontWeight="bold" fontSize="sm" color="gray.300">Comercial</Text>
                                            <ProfileField label="Endereço" value={`${user.commercialStreet}, ${user.commercialNumber}`} />
                                            <ProfileField label="Bairro" value={user.commercialNeighborhood} />
                                            <ProfileField label="Cidade/Estado" value={`${user.commercialCity}/${user.commercialState}`} />
                                            <ProfileField label="CEP" value={maskCEP(user.commercialCep)} />
                                        </VStack>
                                    )}
                                </Stack>
                            </Box>

                            {/* NOVO: Processos Pré-Cadastrados */}
                            {user.investments && user.investments.length > 0 && (
                                <Box>
                                    <Heading size="sm" mb={4} color="brand.500">Processos Vinculados (Pré-Cadastrados)</Heading>
                                    <VStack align="stretch" gap={3}>
                                        {user.investments.map((inv: InvestmentPreview, idx: number) => (
                                            <Flex key={idx} p={3} bg="gray.900" borderRadius="md" align="center" gap={4} border="1px solid" borderColor="gray.700">
                                                <Flex boxSize={10} bg="brand.900" borderRadius="md" align="center" justify="center">
                                                    <Icon as={PiScalesDuotone} color="brand.400" boxSize={6} />
                                                </Flex>
                                                <Box>
                                                    <Text fontWeight="bold" fontSize="sm">{inv.asset?.processNumber}</Text>
                                                    {inv.asset?.nickname && <Text fontSize="xs" color="gray.400">{inv.asset.nickname}</Text>}
                                                    {!inv.asset?.nickname && inv.asset?.origemProcesso && <Text fontSize="xs" color="gray.400">{inv.asset.origemProcesso}</Text>}
                                                </Box>
                                            </Flex>
                                        ))}
                                    </VStack>
                                </Box>
                            )}

                            <ShadowCandidatesSection
                                userId={user.id}
                                selectedIds={shadowUserIds}
                                onChange={setShadowUserIds}
                                disabled={isLoading}
                            />

                            {/* Bloco de Documentos */}
                            <Box>
                                <Heading size="sm" mb={4} color="brand.500">Documentos Anexados</Heading>
                                {(!user.personalDocumentUrls || user.personalDocumentUrls.length === 0) ? (
                                    <Box p={4} bg="gray.900" borderRadius="md" border="1px dashed" borderColor="gray.600">
                                        <Text color="gray.500" fontSize="sm" textAlign="center">Nenhum documento anexado. (Usuário isentou-se do envio)</Text>
                                    </Box>
                                ) : (
                                    <Flex gap={2} flexWrap="wrap" p={4} bg="gray.900" borderRadius="md">
                                        {user.personalDocumentUrls.map((url, index) => (
                                            <Link key={index} href={url} target='_blank' color="brand.600">
                                                <Button size="sm" bgColor={'brand.700'} color={'white'} _hover={{ bgColor: 'brand.900' }} gap={2}>
                                                    <Icon as={PiDownloadDuotone} />
                                                    {decodeURIComponent(url.split('/').pop()?.split('-').pop() || `Documento ${index + 1}`)}
                                                </Button>
                                            </Link>
                                        ))}
                                    </Flex>
                                )}
                            </Box>

                        </VStack>
                    </Dialog.Body>
                    <Dialog.Footer mt={4} pt={4} borderTop="1px solid" borderColor="gray.700">
                        {isLoading ? (
                            <Flex align="center" gap={2}>
                                <Spinner size="sm" />
                                Processando...
                            </Flex>
                        ) : (
                            <VStack align="stretch" w="100%" gap={3}>
                                <Field.Root>
                                    <Field.Label fontSize="sm" color="gray.400">Motivo da rejeição (opcional)</Field.Label>
                                    <Textarea
                                        placeholder="Descreva o motivo para rejeitar este perfil..."
                                        value={rejectionReason}
                                        onChange={(e) => setRejectionReason(e.target.value)}
                                        bgColor="gray.900"
                                        borderColor="gray.600"
                                        rows={2}
                                    />
                                </Field.Root>
                                {sharedDocumentNotice && (
                                    <Box role="alert" p={3} bg="orange.900" borderRadius="md" border="1px solid" borderColor="orange.600">
                                        <Text fontSize="sm">{sharedDocumentNotice}</Text>
                                    </Box>
                                )}
                                <Flex justify="flex-end" gap={3}>
                                    <Button colorPalette="red" onClick={handleReject} variant="solid">
                                        <Icon as={PiXCircle} /> Rejeitar Perfil
                                    </Button>
                                    <Button colorPalette="green" onClick={handleApprove}>
                                        <Icon as={PiCheckCircle} /> {sharedDocumentNotice ? 'Aprovar mesmo assim' : 'Aprovar e Ativar Acesso'}
                                    </Button>
                                </Flex>
                            </VStack>
                        )}
                    </Dialog.Footer>
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}