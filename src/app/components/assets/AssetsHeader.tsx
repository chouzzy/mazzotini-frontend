'use client';

import {
    Flex,
    Heading,
    Text,
    VStack,
    Tag,
    SimpleGrid,
    Stat,
    Icon,
    Button,
    Badge,
    Box,
} from '@chakra-ui/react';
// 1. Importar o novo ícone e o router
import { PiWallet, PiScales, PiChartLineUp, PiArrowsClockwise, PiPencilSimple, PiGavelDuotone, PiIdentificationCardDuotone, PiFolderSimpleUser } from 'react-icons/pi';
import { SwitchFolderDialog } from './SwitchFolderDialog';
import { DetailedCreditAsset } from '@/app/processos/[legalOneId]/page';
import { useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import axios from 'axios';
import { toaster } from '@/components/ui/toaster';
import { useRouter } from 'next/navigation'; 
import { Tooltip } from '@/components/ui/tooltip';
import { useApi } from '@/hooks/useApi'; // <-- Importar o hook da API
import { getStatusLabel, getStatusColor, type StatusAudience } from '@/utils/assetStatus';

// Funções auxiliares
const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

// Sem mapa local aqui: esta página de detalhe é aberta tanto por admin/operador
// quanto pelo investidor (o dashboard do cliente linka para /processos/[legalOneId]),
// então o público é resolvido em tempo de render pela role — ver `audience` abaixo.

interface AssetHeaderProps {
    asset: DetailedCreditAsset;
    onRefresh?: () => void;
}

export function AssetHeader({ asset, onRefresh }: AssetHeaderProps) {
    const [isSyncing, setIsSyncing] = useState(false);
    const { getAccessTokenSilently } = useAuth0();
    const router = useRouter(); 

    // Busca o perfil para saber se é Admin ou Operador
    const { data: myProfile } = useApi<any>('/api/users/me');
    const isAdminOrOperator = myProfile?.role === 'ADMIN' || myProfile?.role === 'OPERATOR';
    const isAdmin = myProfile?.role === 'ADMIN';
    const [isSwitchOpen, setIsSwitchOpen] = useState(false);

    // Enquanto o perfil não chega, trata como cliente: é o padrão seguro, pois
    // um flash de "Falha no Legal One" para o investidor é pior que o inverso.
    const audience: StatusAudience = isAdminOrOperator ? 'internal' : 'client';
    const translateStatus = (status: string) => getStatusLabel(status, audience);
    const getStatusColorPalette = (status: string) => getStatusColor(status, audience);

    const handleSync = async () => {
        setIsSyncing(true);
        toaster.create({
            title: 'Sincronização Iniciada',
            description: "Buscando novos andamentos no Legal One...",
            type: 'info',
            duration: 9000,
            closable: true,
        });

        try {
            const token = await getAccessTokenSilently();
            const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

            await axios.post(
                `${apiBaseUrl}/api/assets/${asset.legalOneId}/sync`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
            );

            setTimeout(() => {
                toaster.create({
                    title: 'Sincronização Concluída!',
                    description: "Os dados do processo foram atualizados.",
                    type: 'success',
                    duration: 5000,
                    closable: true,
                });
                window.location.reload();
            }, 3000);

        } catch (error: any) {
            // Uma parte pode ter entrado (os andamentos, quando só os documentos falharam)
            onRefresh?.();
            toaster.create({
                title: 'Erro na Sincronização',
                description: error?.response?.data?.error || 'Não foi possível buscar as atualizações. Tente novamente.',
                type: 'error',
                duration: 9000,
                closable: true,
            });
        } finally {
            setTimeout(() => setIsSyncing(false), 3000);
        }
    };

    const handleEdit = () => {
        router.push(`/processos/${asset.legalOneId}/editar`);
    };

    return (
        <VStack align="stretch" gap={6} minW={0}>

            <Flex justify="space-between" align={{ base: 'stretch', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={4}>
                <VStack align="start" gap={2} minW={0} flex={1}>
                        <Flex>
                            {asset.legalOneType == 'Lawsuit' && (<Badge colorPalette="blue" color={'white'} variant={'solid'} borderRadius={2} mt={0.5} textTransform="uppercase">Processo Principal</Badge>)}
                            {asset.legalOneType == 'Appeal' && (<Badge colorPalette="orange" color={'white'} variant={'solid'} borderRadius={2} mt={0.5} textTransform="uppercase">Recurso</Badge>)}
                            {asset.legalOneType == 'ProceduralIssue' && (<Badge colorPalette="purple" color={'white'} variant={'solid'} borderRadius={2} mt={0.5} textTransform="uppercase">Incidente</Badge>)}
                        </Flex>
                    <Flex align="center" gap={2} minW={0}>
                        <PiGavelDuotone color='#B8A76E' size={24} style={{ flexShrink: 0 }} />
                        <Heading as="h1" color="white" size={{ base: 'lg', md: 'xl' }} wordBreak="break-word">{asset.processNumber}</Heading>
                    </Flex>
                    <Flex align="center" gap={2} minW={0}>
                        <PiScales color='#B8A76E' size={24} style={{ flexShrink: 0 }} />
                        <Text color="gray.400" lineClamp={1}>{asset.origemProcesso || "Processo N°"}</Text>
                    </Flex>
                    {asset.nickname && (
                        <Flex align="center" gap={2} minW={0}>
                            <PiIdentificationCardDuotone color='#B8A76E' size={24} style={{ flexShrink: 0 }} />
                            <Text color="gray.400" lineClamp={1}>{asset.nickname}</Text>
                        </Flex>
                    )}
                </VStack>
                <Flex gap={3} align="center" wrap="wrap">

                    {isAdminOrOperator && (
                        <>
                            <Button onClick={handleEdit} colorScheme="black" gap={2}>
                                <Icon as={PiPencilSimple} />
                                Editar
                            </Button>

                            <Button
                                onClick={handleSync}
                                loading={isSyncing}
                                loadingText="Sincronizando"
                                bgColor="brand.500"
                                gap={2}
                            >
                                <Icon as={PiArrowsClockwise} />
                                Sincronizar<Box as="span" display={{ base: 'none', md: 'inline' }}> Andamentos</Box>
                            </Button>
                        </>
                    )}

                    {isAdmin && !!asset.legalOneId && (
                        <>
                            <Button onClick={() => setIsSwitchOpen(true)} variant="outline" gap={2}>
                                <Icon as={PiFolderSimpleUser} />
                                Trocar pasta
                            </Button>
                            <SwitchFolderDialog
                                open={isSwitchOpen}
                                onClose={() => setIsSwitchOpen(false)}
                                legalOneId={asset.legalOneId}
                            />
                        </>
                    )}

                    {isAdminOrOperator && (
                        <Tag.Root size="lg" variant="solid" colorPalette={getStatusColorPalette(asset.status)}>
                            <Tag.Label>{translateStatus(asset.status)}</Tag.Label>
                        </Tag.Root>
                    )}
                </Flex>
            </Flex>

            <SimpleGrid columns={{ base: 1, md: 3 }} gap={6}>
                <Tooltip
                    showArrow
                    contentProps={{ css: { "--tooltip-bg": "#B8A76E", padding: "8px", fontSize: "14px", fontStyle: "italic", fontWeight: 'normal' } }}
                    content="Este é o valor total estimado do crédito no processo. Não representa um valor exato de valorização nem a sua participação específica, mas sim o montante total do processo."
                >
                    <Stat.Root bg="gray.900" p={5} borderRadius="md" cursor="pointer">
                        <Stat.Label color={'gray.200'} display="flex" alignItems="center" gap={2}><Icon as={PiWallet} color={'brand.600'} /> Estimativa Atual do Valor Total do Crédito</Stat.Label>
                        <Stat.ValueText fontSize="2xl">{formatCurrency(asset.currentValue)}</Stat.ValueText>
                    </Stat.Root>
                </Tooltip>
            </SimpleGrid>
        </VStack>
    );
}