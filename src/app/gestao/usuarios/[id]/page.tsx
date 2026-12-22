'use client';

import {
    Flex, Heading, Text, VStack, Button, Icon, Field, Input, SimpleGrid, Spinner, createListCollection, Select, Portal, Checkbox, Stack, RadioGroup, Box,
    HStack, IconButton, Separator, FileUpload, CheckboxGroup, Alert, Fieldset, Dialog, CloseButton, Card, Badge, Accordion, Combobox,
} from "@chakra-ui/react";
import { useForm, SubmitHandler, Controller, useController } from "react-hook-form";
import { useAuth0 } from '@auth0/auth0-react';
import axios from 'axios';
import { PiArrowLeft, PiFloppyDisk, PiFilePdf, PiTrash, PiEye, PiUploadSimple, PiWarningCircle, PiKey, PiEnvelope, PiCurrencyCircleDollar, PiClock, PiCheckCircle, PiDownloadSimple, PiLinkSimple, PiCaretDownBold } from "react-icons/pi";
import { Toaster, toaster } from "@/components/ui/toaster";
import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import { maskCPFOrCNPJ, maskPhone, unmask } from "@/utils/masks";
import { useApi } from "@/hooks/useApi";
import Link from 'next/link';
import { AssetOptionsResponse, UserStagingDocument } from '@/types/api';
import { AddressBlock } from "@/app/components/management/AddressBlock";
import { InvestmentsSummary } from "@/app/components/management/InvestmentsSummary";
import { ReferralDialog } from "@/app/components/management/ReferralDialog";
import { processesNotWith, processesToMove, ProcessToMove, referralOutcome } from "@/utils/referralChange";

// ============================================================================
//  INTERFACES
// ============================================================================

interface UserFormData {
    name: string;
    cpfOrCnpj: string;
    rg: string;
    birthDate: string;
    gender: "Male" | "Female";
    cellPhone: string;
    phone?: string;
    infoEmail?: string;
    profession?: string;
    contactPreference: string[];
    referredById?: string;
    manualReferral?: string;
    unknownAssociate: boolean;
    residentialCep: string;
    residentialStreet: string;
    residentialNumber: string;
    residentialComplement?: string;
    residentialNeighborhood: string;
    residentialCity: string;
    residentialState: string;
    useCommercialAddress: boolean;
    commercialCep?: string;
    commercialStreet?: string;
    commercialNumber?: string;
    commercialComplement?: string;
    commercialNeighborhood?: string;
    commercialCity?: string;
    commercialState?: string;
    correspondenceAddress: "residential" | "commercial";
    nationality: string;
    maritalStatus: string;

    personalDocumentUrls: string[];
    personalDocuments?: FileList;
}

interface Associate { value: string; label: string; }

/**
 * A pergunta do diálogo da indicação. `save`: ao salvar a indicação trocada, com o formulário a
 * gravar em `data`. `apply`: pelo aviso da indicação já gravada, só com os processos.
 */
interface ReferralPrompt {
    mode: 'save' | 'apply';
    data?: UserFormData;
    /** Cadastro importado do Legal One: o associado escolhido no card, gravado sem o formulário. */
    importedAssociateId?: string;
    associateName: string;
    processes: ProcessToMove[];
}

// ============================================================================
//  COLEÇÕES
// ============================================================================
const estadoCivilCollection = createListCollection({
    items: [
        { label: "Solteiro(a)", value: "Solteiro(a)" },
        { label: "Casado(a)", value: "Casado(a)" },
        { label: "Divorciado(a)", value: "Divorciado(a)" },
        { label: "Viúvo(a)", value: "Viúvo(a)" },
        { label: "União Estável", value: "União Estável" },
    ],
});

const nacionalidadesCollection = createListCollection({
    items: [
        { label: "Brasileira", value: "Brasileira" },
        { label: "Portuguesa", value: "Portuguesa" },
        { label: "Italiana", value: "Italiana" },
        { label: "Outra", value: "Outra" },
    ],
});

// ============================================================================
//  SEÇÃO: DOCUMENTOS TRANSITÓRIOS DO CLIENTE (ADMIN VIEW)
// ============================================================================
const SECTION_CATEGORIES = createListCollection({
    items: [
        { label: 'Jurídico — Termo de Cessão', value: 'JURIDICO|TERMO_CESSAO' },
        { label: 'Jurídico — Procuração', value: 'JURIDICO|PROCURACAO' },
        { label: 'Jurídico — Outro', value: 'JURIDICO|OUTRO_JURIDICO' },
        { label: 'Privado/Financeiro — Cessão', value: 'PRIVADO_FINANCEIRO|CESSAO' },
        { label: 'Privado/Financeiro — Honorários', value: 'PRIVADO_FINANCEIRO|HONORARIOS' },
        { label: 'Privado/Financeiro — Orientação Financeira', value: 'PRIVADO_FINANCEIRO|ORIENTACAO_FINANCEIRA' },
        { label: 'Privado/Financeiro — Orientação Fiscal', value: 'PRIVADO_FINANCEIRO|ORIENTACAO_FISCAL' },
        { label: 'Privado/Financeiro — Comprovantes', value: 'PRIVADO_FINANCEIRO|COMPROVANTE' },
        { label: 'Privado/Financeiro — Notas Fiscais', value: 'PRIVADO_FINANCEIRO|NOTA_FISCAL' },
        { label: 'Privado/Financeiro — Diversos', value: 'PRIVADO_FINANCEIRO|DIVERSOS' },
        { label: 'Processual — Sentença', value: 'PROCESSUAL|SENTENCA' },
        { label: 'Processual — Despacho', value: 'PROCESSUAL|DESPACHO' },
        { label: 'Processual — Outro', value: 'PROCESSUAL|OUTRO_PROCESSUAL' },
    ],
});

function AdminStagingDocumentsSection({ userId }: { userId: string }) {
    const { getAccessTokenSilently } = useAuth0();
    const { data, isLoading, mutate } = useApi<{ user: any; docs: UserStagingDocument[] }>(`/api/management/users/${userId}/staging-documents`);
    // Todos os processos, pela lista curta: a lista completa limitada a 999 deixava de fora o resto da base
    const { data: userAssets, isLoading: isLoadingAssets } = useApi<AssetOptionsResponse>(`/api/assets/options`);

    const [selectedDoc, setSelectedDoc]           = useState<UserStagingDocument | null>(null);
    const [selectedAsset, setSelectedAsset]       = useState<string>('');
    const [assetInputValue, setAssetInputValue]   = useState<string>('');
    const [selectedSectionCat, setSelectedSectionCat] = useState<string>('');
    const [isAttaching, setIsAttaching]           = useState(false);

    const allAssetItems = useMemo(
        () => (userAssets?.items || []).map(a => ({
            label: a.processNumber || a.nickname || String(a.legalOneId),
            sublabel: a.nickname && a.processNumber ? a.nickname : undefined,
            value: String(a.legalOneId),
            searchText: `${a.processNumber || ''} ${a.nickname || ''} ${a.legalOneId}`.toLowerCase(),
        })),
        [userAssets]
    );

    const filteredAssetItems = useMemo(() => {
        const q = assetInputValue.trim().toLowerCase();
        if (!q) return allAssetItems;
        return allAssetItems.filter(a => a.searchText.includes(q));
    }, [allAssetItems, assetInputValue]);

    const assetsComboCollection = useMemo(
        () => createListCollection({ items: filteredAssetItems }),
        [filteredAssetItems]
    );

    const clearAttach = () => {
        setSelectedDoc(null);
        setSelectedAsset('');
        setAssetInputValue('');
        setSelectedSectionCat('');
    };

    const handleAttach = async () => {
        if (!selectedDoc || !selectedAsset || !selectedSectionCat) return;
        const [section, category] = selectedSectionCat.split('|');
        setIsAttaching(true);
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            await axios.post(
                `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/staging-documents/${selectedDoc.id}/attach`,
                { assetLegalOneId: parseInt(selectedAsset, 10), section, category },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toaster.create({ title: 'Documento vinculado ao processo!', type: 'success' });
            clearAttach();
            mutate();
        } catch (err: any) {
            toaster.create({ title: err?.response?.data?.error || 'Erro ao vincular.', type: 'error' });
        } finally {
            setIsAttaching(false);
        }
    };

    const docs    = data?.docs || [];
    const pending = docs.filter(d => d.status === 'PENDING');

    return (
        <Box mt={8}>
            <Separator borderColor="gray.700" mb={6} />

            {/* Header da seção */}
            <Box borderRadius="xl" overflow="hidden" border="1px solid" borderColor="gray.700">
                <Flex px={5} py={4} bg="gray.800" align="center" gap={3}>
                    <Icon as={PiCurrencyCircleDollar} color="orange.400" boxSize={5} flexShrink={0} />
                    <Text fontWeight="bold" color="white" flex={1}>Documentos Financeiros do Cliente</Text>
                    {pending.length > 0 && (
                        <Badge colorPalette="orange" size="sm">
                            {pending.length} pendente{pending.length > 1 ? 's' : ''}
                        </Badge>
                    )}
                </Flex>

                <Box bg="gray.900" px={4} py={isLoading || docs.length === 0 ? 4 : 0}>
                    {isLoading && <Spinner size="sm" />}

                    {!isLoading && docs.length === 0 && (
                        <Text color="gray.500" fontSize="sm">Este cliente ainda não enviou nenhum documento.</Text>
                    )}

                    {!isLoading && docs.length > 0 && (
                        <VStack align="stretch" gap={0}>
                            {docs.map((doc, i) => {
                                const isPending  = doc.status === 'PENDING';
                                const isSelected = selectedDoc?.id === doc.id;
                                const isLast     = i === docs.length - 1;
                                return (
                                    <Box
                                        key={doc.id}
                                        borderBottom={isLast ? 'none' : '1px solid'}
                                        borderColor="gray.800"
                                        bg={isSelected ? 'orange.950' : 'gray.900'}
                                        transition="all 0.15s"
                                    >
                                        <Flex
                                            display="flex" flexDirection="row" alignItems="center"
                                            gap={3} px={2} h="56px"
                                        >
                                            <Icon as={PiFilePdf} color="red.400" boxSize={5} flexShrink={0} />
                                            <Text flex={1} fontSize="sm" fontWeight="medium" color="gray.100"
                                                overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">
                                                {doc.fileName}
                                            </Text>
                                            {doc.status === 'ATTACHED' ? (
                                                <Badge colorPalette="green" size="sm" variant="subtle" flexShrink={0}>
                                                    {doc.attachedToAssetName}
                                                </Badge>
                                            ) : doc.category ? (
                                                <Badge colorPalette="gray" size="sm" variant="subtle" flexShrink={0}>
                                                    {doc.category}
                                                </Badge>
                                            ) : null}
                                            <HStack gap={1} flexShrink={0}>
                                                <Badge
                                                    colorPalette={isPending ? 'orange' : 'green'}
                                                    variant="subtle" size="sm" gap={1}
                                                >
                                                    <Icon as={isPending ? PiClock : PiCheckCircle} boxSize={3} />
                                                    {isPending ? 'Pendente' : 'Vinculado'}
                                                </Badge>
                                                <Link href={doc.fileUrl} target="_blank">
                                                    <Button size="xs" variant="ghost" colorPalette="gray">
                                                        <Icon as={PiDownloadSimple} />
                                                    </Button>
                                                </Link>
                                                {isPending && (
                                                    <Button
                                                        size="xs"
                                                        colorPalette={isSelected ? 'gray' : 'orange'}
                                                        variant="solid"
                                                        gap={1}
                                                        onClick={() => isSelected ? clearAttach() : setSelectedDoc(doc)}
                                                    >
                                                        <Icon as={PiLinkSimple} />
                                                        {isSelected ? 'Cancelar' : 'Vincular'}
                                                    </Button>
                                                )}
                                            </HStack>
                                        </Flex>

                                        {/* Painel inline de vinculação */}
                                        {isSelected && (
                                            <Box px={2} pb={3} pt={2}>
                                                <Box p={4} bg="gray.800" borderRadius="lg" border="1px solid" borderColor="gray.700">
                                                <VStack align="stretch" gap={3}>
                                                    <Text fontSize="xs" fontWeight="semibold" color="gray.400" textTransform="uppercase" letterSpacing="wider">
                                                        Selecione o processo e a categoria
                                                    </Text>

                                                    {/* Combobox pesquisável para processos */}
                                                    <Field.Root>
                                                        <Field.Label fontSize="xs" color="gray.400">
                                                            Processo {isLoadingAssets ? '(carregando...)' : `(${allAssetItems.length} disponíveis)`}
                                                        </Field.Label>
                                                        <Combobox.Root
                                                            collection={assetsComboCollection}
                                                            value={selectedAsset ? [selectedAsset] : []}
                                                            onValueChange={e => {
                                                                setSelectedAsset(e.value[0] ?? '');
                                                                setAssetInputValue(e.items[0]?.label ?? '');
                                                            }}
                                                            inputValue={assetInputValue}
                                                            onInputValueChange={e => {
                                                                setAssetInputValue(e.inputValue);
                                                                if (!e.inputValue) setSelectedAsset('');
                                                            }}
                                                        >
                                                            <Combobox.Control>
                                                                <Combobox.Input asChild autoComplete="off">
                                                                    <Input
                                                                        size="sm" bg="gray.900" borderColor="gray.600"
                                                                        placeholder="Buscar por número do processo..."
                                                                        _hover={{ borderColor: 'gray.500' }}
                                                                        _focus={{ borderColor: 'orange.500' }}
                                                                    />
                                                                </Combobox.Input>
                                                                <Combobox.IndicatorGroup>
                                                                    <Combobox.ClearTrigger />
                                                                    <Combobox.Trigger />
                                                                </Combobox.IndicatorGroup>
                                                            </Combobox.Control>
                                                            <Portal>
                                                                <Combobox.Positioner>
                                                                    <Combobox.Content
                                                                        maxH="220px" overflowY="auto"
                                                                        bg="gray.800" borderColor="gray.600"
                                                                        boxShadow="lg"
                                                                    >
                                                                        {assetsComboCollection.items.length === 0 && (
                                                                            <Combobox.Empty px={3} py={2} fontSize="sm" color="gray.500">
                                                                                Nenhum processo encontrado
                                                                            </Combobox.Empty>
                                                                        )}
                                                                        {assetsComboCollection.items.map(item => (
                                                                            <Combobox.Item
                                                                                key={item.value} item={item}
                                                                                px={3} py={2} fontSize="sm" cursor="pointer"
                                                                                _hover={{ bg: 'gray.600' }}
                                                                                _highlighted={{ bg: 'gray.600' }}
                                                                                _selected={{ bg: 'orange.800/60', color: 'orange.200' }}
                                                                            >
                                                                                {item.label}
                                                                                <Combobox.ItemIndicator />
                                                                            </Combobox.Item>
                                                                        ))}
                                                                    </Combobox.Content>
                                                                </Combobox.Positioner>
                                                            </Portal>
                                                        </Combobox.Root>
                                                    </Field.Root>

                                                    {/* Select de categoria */}
                                                    <Field.Root>
                                                        <Field.Label fontSize="xs" color="gray.400">Seção / Categoria</Field.Label>
                                                        <Select.Root
                                                            collection={SECTION_CATEGORIES}
                                                            value={selectedSectionCat ? [selectedSectionCat] : []}
                                                            onValueChange={e => setSelectedSectionCat(e.value[0])}
                                                            size="sm"
                                                        >
                                                            <Select.HiddenSelect />
                                                            <Select.Control>
                                                                <Select.Trigger bg="gray.900" borderColor="gray.600" _hover={{ borderColor: 'gray.500' }}>
                                                                    <Select.ValueText placeholder="Selecionar categoria..." />
                                                                </Select.Trigger>
                                                            </Select.Control>
                                                            <Portal>
                                                                <Select.Positioner>
                                                                    <Select.Content bg="gray.800" borderColor="gray.600" boxShadow="lg">
                                                                        {SECTION_CATEGORIES.items.map(item => (
                                                                            <Select.Item
                                                                                key={item.value} item={item}
                                                                                px={3} py={2} fontSize="sm" cursor="pointer"
                                                                                _hover={{ bg: 'gray.600' }}
                                                                                _highlighted={{ bg: 'gray.600' }}
                                                                                _selected={{ bg: 'orange.800/60', color: 'orange.200' }}
                                                                            >
                                                                                <Select.ItemText>{item.label}</Select.ItemText>
                                                                                <Select.ItemIndicator />
                                                                            </Select.Item>
                                                                        ))}
                                                                    </Select.Content>
                                                                </Select.Positioner>
                                                            </Portal>
                                                        </Select.Root>
                                                    </Field.Root>

                                                    <HStack justify="flex-end" gap={2} pt={1}>
                                                        <Button size="sm" variant="ghost" colorPalette="gray" onClick={clearAttach}>
                                                            Cancelar
                                                        </Button>
                                                        <Button
                                                            size="sm" colorPalette="orange" variant="solid"
                                                            loading={isAttaching}
                                                            disabled={!selectedAsset || !selectedSectionCat}
                                                            onClick={handleAttach}
                                                            gap={1}
                                                        >
                                                            <Icon as={PiLinkSimple} /> Confirmar Vinculação
                                                        </Button>
                                                    </HStack>
                                                </VStack>
                                                </Box>
                                            </Box>
                                        )}
                                    </Box>
                                );
                            })}
                        </VStack>
                    )}
                </Box>
            </Box>
        </Box>
    );
}

// ============================================================================
//  PÁGINA PRINCIPAL
// ============================================================================
export default function EditUserPage() {
    const { getAccessTokenSilently } = useAuth0();
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Estados para seção de segurança
    const [isSendingReset, setIsSendingReset] = useState(false);
    const [resetLink, setResetLink] = useState<string | null>(null);
    const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
    const [isEmailDialogOpen, setIsEmailDialogOpen] = useState(false);
    const [newEmail, setNewEmail] = useState('');
    const [confirmEmail, setConfirmEmail] = useState('');
    const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);
    const emailInputRef = useRef<HTMLInputElement>(null);
    // Levar o associado da indicação para os processos? O `open` fica separado dos dados para o
    // diálogo não esvaziar durante a animação de saída
    const [referralPrompt, setReferralPrompt] = useState<ReferralPrompt | null>(null);
    const [isReferralOpen, setIsReferralOpen] = useState(false);
    const [isApplyingReferral, setIsApplyingReferral] = useState(false);
    // Cadastro importado do Legal One: associado escolhido no card próprio
    const [importedAssociate, setImportedAssociate] = useState<string>('');
    // Muda depois de enviar os anexos, para o campo de arquivos voltar vazio
    const [uploadFieldKey, setUploadFieldKey] = useState(0);
    const router = useRouter();
    const params = useParams();
    const userId = params.id as string;

    // 1. Busca dados do usuário e solicitações pendentes
    const { data: myProfile, isLoading: isLoadingProfile } = useApi<{ role: string }>('/api/users/me');
    const { data: userData, isLoading: isLoadingUser, mutate: mutateUser } = useApi<any>(`/api/management/users/${userId}`);
    const { data: associates, isLoading: isLoadingAssociates } = useApi<Associate[]>('/api/users/associates');
    const { data: pendingChanges, mutate: mutatePendingChanges } = useApi<any[]>('/api/management/profile-changes');
    const pendingChange = pendingChanges?.find((r: any) => r.userId === userId) || null;

    // =================================================================
    //  A CORREÇÃO: Adicionado 'getValues' na destruturação
    // =================================================================
    const { register, handleSubmit, formState: { errors }, control, watch, setValue, getValues, reset } = useForm<UserFormData>({
        defaultValues: {
            nationality: 'Brasileira',
            useCommercialAddress: false,
            contactPreference: [],
            correspondenceAddress: 'residential',
            unknownAssociate: false,
            personalDocumentUrls: [] // Inicializa vazio
        }
    });
    // =================================================================

    // 2. Popula o form, só quando muda o cadastro, e não a carteira: levar a indicação para os
    // processos recarrega o usuário, e o que foi digitado e ainda não salvo não pode sumir
    const profileKey = useMemo(() => userData ? JSON.stringify({ ...userData, investments: undefined }) : null, [userData]);
    useEffect(() => {
        if (userData) {
            reset({
                ...userData,
                birthDate: userData.birthDate ? new Date(userData.birthDate).toISOString().split('T')[0] : '',
                contactPreference: userData.contactPreference ? userData.contactPreference.split(',') : [],
                // Cadastros antigos podem ter os dois campos gravados. O associado cadastrado
                // tem prioridade (como no resto do sistema); senão, salvar apagaria o vínculo.
                unknownAssociate: !userData.referredById && !!userData.indication,
                manualReferral: userData.indication,
                useCommercialAddress: !!userData.commercialCep,
                personalDocumentUrls: userData.personalDocumentUrls || []
            });
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profileKey, reset]);

    const useCommercialAddress = watch('useCommercialAddress');
    const unknownAssociate = watch('unknownAssociate');
    const cpfOrCnpjValue = watch('cpfOrCnpj');
    const personalDocuments = watch('personalDocumentUrls') || [];

    const unmaskedCpfOrCnpj = unmask(cpfOrCnpjValue || '');
    const isCnpj = unmaskedCpfOrCnpj.length > 11;

    // O próprio cliente fica fora da lista: ele não pode ser indicado por ele mesmo
    const associateOptions = useMemo(() => (associates || []).filter(a => a.value !== userId), [associates, userId]);
    const associatesCollection = useMemo(() => createListCollection({ items: associateOptions }), [associateOptions]);
    const contactPreference = useController({ control, name: "contactPreference", defaultValue: [] });

    // Com o formulário mostrando a indicação gravada, os processos que estão com outro associado
    // (ou sem) podem receber o da indicação, sem trocá-la: processos que chegaram depois, ou
    // quando a indicação foi salva sem levar o associado
    const formReferral = unknownAssociate ? null : (watch('referredById') || null);
    const savedReferral = associateOptions.find(a => a.value === userData?.referredById) ?? null;
    const processesOutside = savedReferral && formReferral === savedReferral.value
        ? processesNotWith(savedReferral.value, userData?.investments ?? [])
        : [];

    // Cadastro importado do Legal One (sem conta no portal): não tem CPF, telefone nem endereço
    // completos, então o formulário não salva. O associado é escolhido num card próprio, vai para
    // os processos agora e passa para a conta quando o cliente se cadastrar (na aprovação, pelo CPF)
    const isImported = typeof userData?.auth0UserId === 'string' && userData.auth0UserId.startsWith('legalone|import|');
    useEffect(() => {
        if (isImported) setImportedAssociate(userData?.referredById ?? '');
    }, [isImported, userData?.referredById]);

    const openReferralPrompt = (prompt: ReferralPrompt) => {
        setReferralPrompt(prompt);
        setIsReferralOpen(true);
    };

    // Função de Exclusão de Documentos Pessoais (com botão type="button" corrigido)
    const handleDeleteDocument = async (indexToRemove: number) => {
        const urlToDelete = personalDocuments[indexToRemove];
        if (!urlToDelete) return;

        const previousDocs = [...personalDocuments];
        const updatedDocs = personalDocuments.filter((_, index) => index !== indexToRemove);
        setValue('personalDocumentUrls', updatedDocs, { shouldDirty: true });

        try {
            const token = await getAccessTokenSilently();
            const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

            await axios.delete(`${apiBaseUrl}/api/management/users/${userId}/documents`, {
                headers: { Authorization: `Bearer ${token}` },
                data: { url: urlToDelete }
            });

            toaster.create({ title: "Documento excluído.", type: "success" });
        } catch (error) {
            console.error("Erro ao deletar documento:", error);
            setValue('personalDocumentUrls', previousDocs);
            toaster.create({ title: "Erro ao excluir.", description: "Não foi possível apagar o arquivo.", type: "error" });
        }
    };

    // Trocar a indicação por um associado cadastrado: antes de salvar, pergunta se ele vai também
    // para os processos do cliente. A indicação só registra quem indicou; o portal do associado
    // usa o associado de cada processo (o da carteira)
    const onSubmit: SubmitHandler<UserFormData> = async (data) => {
        const nextReferral = data.unknownAssociate ? null : (data.referredById || null);
        const processes = processesToMove(userData?.referredById, nextReferral, userData?.investments ?? []);
        if (processes.length > 0) {
            const associateName = associateOptions.find(a => a.value === nextReferral)?.label ?? 'o associado indicado';
            openReferralPrompt({ mode: 'save', data, associateName, processes });
            return;
        }
        await saveUser(data, null);
    };

    /**
     * Salva o cadastro; com `referral`, o associado indicado vai também para os processos que o
     * diálogo mostrou (e só para eles).
     */
    const saveUser = async (data: UserFormData, referral: { associateName: string; processes: ProcessToMove[] } | null) => {
        setIsSubmitting(true);
        try {
            const token = await getAccessTokenSilently();
            const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

            const payload = {
                name: data.name,
                cpfOrCnpj: unmask(data.cpfOrCnpj),
                rg: data.rg,
                birthDate: data.birthDate,
                gender: data.gender,
                cellPhone: unmask(data.cellPhone),
                phone: unmask(data.phone || ''),
                profession: data.profession,
                contactPreference: data.contactPreference?.join(','),
                infoEmail: data.infoEmail,
                referredById: data.unknownAssociate ? null : data.referredById,
                indication: data.unknownAssociate ? data.manualReferral : null,
                residentialCep: unmask(data.residentialCep),
                residentialStreet: data.residentialStreet,
                residentialNumber: data.residentialNumber,
                residentialComplement: data.residentialComplement,
                residentialNeighborhood: data.residentialNeighborhood,
                residentialCity: data.residentialCity,
                residentialState: data.residentialState,
                correspondenceAddress: data.correspondenceAddress,
                // Sem endereço comercial, os campos vão como null para o backend apagar o antigo
                ...(data.useCommercialAddress ? {
                    commercialCep: unmask(data.commercialCep || ''),
                    commercialStreet: data.commercialStreet,
                    commercialNumber: data.commercialNumber,
                    commercialComplement: data.commercialComplement,
                    commercialNeighborhood: data.commercialNeighborhood,
                    commercialCity: data.commercialCity,
                    commercialState: data.commercialState,
                } : {
                    commercialCep: null,
                    commercialStreet: null,
                    commercialNumber: null,
                    commercialComplement: null,
                    commercialNeighborhood: null,
                    commercialCity: null,
                    commercialState: null,
                }),
                nationality: data.nationality,
                maritalStatus: data.maritalStatus,
            };

            // Salva direto: a etapa de confirmação foi retirada a pedido do escritório (06/10).
            // O backend descarta as solicitações antigas que ainda estiverem pendentes.
            const res = await axios.patch(
                `${apiBaseUrl}/api/management/users/${userId}`,
                {
                    ...payload,
                    ...(referral ? {
                        applyReferralToInvestments: true,
                        referralInvestmentIds: referral.processes.map(p => p.investmentId),
                    } : {}),
                },
                { headers: { Authorization: `Bearer ${token}` } },
            );

            // O cadastro já está salvo: o aviso sai agora, sem esperar os anexos
            toaster.create(referral
                ? referralOutcome('save', referral.associateName, referral.processes.length, res.data?.investmentsUpdated)
                : { title: "Cadastro atualizado!", description: "As alterações já estão valendo.", type: "success" });

            // Documentos escolhidos no formulário: sobem um a um depois do cadastro salvo
            const files = data.personalDocuments ? Array.from(data.personalDocuments) : [];
            const failedUploads: string[] = [];
            for (const file of files) {
                const formData = new FormData();
                formData.append('document', file);
                try {
                    await axios.post(`${apiBaseUrl}/api/management/users/${userId}/documents`, formData, { headers: { Authorization: `Bearer ${token}` } });
                } catch (uploadError: any) {
                    failedUploads.push(`${file.name}: ${uploadError.response?.data?.error || 'erro ao enviar'}`);
                }
            }
            if (files.length > 0) {
                // Limpa a escolha, para um novo salvamento não mandar os mesmos arquivos
                setValue('personalDocuments', undefined);
                setUploadFieldKey(key => key + 1);
            }

            mutateUser();
            mutatePendingChanges();
            const sentUploads = files.length - failedUploads.length;
            if (sentUploads > 0) {
                toaster.create({ title: sentUploads === 1 ? '1 documento anexado' : `${sentUploads} documentos anexados`, type: 'success' });
            }
            if (failedUploads.length > 0) {
                toaster.create({
                    title: failedUploads.length === 1 ? 'Um documento não foi enviado' : `${failedUploads.length} documentos não foram enviados`,
                    description: failedUploads.join(' · '),
                    type: 'warning',
                });
            }

        } catch (error: any) {
            console.error("Erro ao salvar o cadastro:", error);
            toaster.create({ title: "Erro ao Salvar", description: error.response?.data?.error || "Erro desconhecido", type: "error" });
        } finally {
            setIsSubmitting(false);
        }
    };

    /** Leva o associado da indicação gravada para os processos que o diálogo mostrou, sem salvar o formulário. */
    const applySavedReferral = async (associateName: string, processes: ProcessToMove[]) => {
        setIsApplyingReferral(true);
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            const res = await axios.post(
                `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${userId}/apply-referral`,
                { investmentIds: processes.map(p => p.investmentId) },
                { headers: { Authorization: `Bearer ${token}` } },
            );
            mutateUser();
            toaster.create(referralOutcome('apply', associateName, processes.length, res.data?.investmentsUpdated));
        } catch (error: any) {
            console.error("Erro ao levar o associado para os processos:", error);
            toaster.create({
                title: "Os processos continuam com o associado anterior",
                // 404: servidor numa versão sem essa rota
                description: error.response?.status === 404
                    ? "O servidor ainda não tem essa opção. Troque o associado de cada processo em Gerenciar Carteira."
                    : error.response?.data?.error || "Erro desconhecido",
                type: "error",
            });
        } finally {
            setIsApplyingReferral(false);
        }
    };

    /** Cadastro importado: grava o associado escolhido no card e, com `processes`, leva para esses processos. */
    const saveImportedAssociate = async (associateId: string, associateName: string, processes: ProcessToMove[]) => {
        setIsApplyingReferral(true);
        try {
            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
            const res = await axios.post(
                `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${userId}/apply-referral`,
                { associateId, investmentIds: processes.map(p => p.investmentId) },
                { headers: { Authorization: `Bearer ${token}` } },
            );
            mutateUser();
            toaster.create(processes.length > 0
                ? referralOutcome('save', associateName, processes.length, res.data?.investmentsUpdated)
                : { title: 'Associado salvo', description: `${associateName} fica como associado deste cadastro.`, type: 'success' });
        } catch (error: any) {
            console.error("Erro ao salvar o associado do cadastro importado:", error);
            toaster.create({
                title: "O associado não foi salvo",
                description: error.response?.status === 404
                    ? "O servidor ainda não tem essa opção."
                    : error.response?.data?.error || "Erro desconhecido",
                type: "error",
            });
        } finally {
            setIsApplyingReferral(false);
        }
    };

    const onSaveImportedAssociate = () => {
        if (!importedAssociate) return;
        const associateName = associateOptions.find(a => a.value === importedAssociate)?.label ?? 'o associado escolhido';
        const processes = processesNotWith(importedAssociate, userData?.investments ?? []);
        if (processes.length > 0) {
            openReferralPrompt({ mode: 'save', importedAssociateId: importedAssociate, associateName, processes });
            return;
        }
        saveImportedAssociate(importedAssociate, associateName, []);
    };

    if (isLoadingProfile || isLoadingUser || isLoadingAssociates) {
        return <Flex w="100%" h="50vh" justify="center" align="center"><Spinner size="xl" /></Flex>;
    }

    // As rotas de gestão de usuários são só de admin (o operador receberia 403 em tudo)
    if (myProfile?.role !== 'ADMIN') {
        return (
            <Flex w="100%" h="50vh" justify="center" align="center">
                <Text color="gray.400">Acesso restrito a administradores.</Text>
            </Flex>
        );
    }

    return (
        <Flex w="100%" p={{ base: 4, md: 8 }} bgColor={'bodyBg'} borderRadius="md" boxShadow="md" flexDir="column" justify="center" align="center" mx='auto'>
            {/* Botão de Voltar */}
            <Flex w="100%" mb={6}>
                <Link href="/gestao/usuarios" passHref>
                    <Button variant="solid" colorPalette="gray" size="sm" gap={2} pl={0}>
                        <Icon as={PiArrowLeft} /> Voltar para Lista
                    </Button>
                </Link>
            </Flex>

            <VStack gap={8} align="stretch" w="100%">
                <VStack align="start">
                    <Heading as="h1" size="xl">Editar Usuário</Heading>
                    <Text color="gray.400">Gerencie os dados cadastrais do cliente.</Text>
                </VStack>

                {/* 1. RESUMO DA CARTEIRA (read-only) */}
                {userData && <InvestmentsSummary userId={userId} investments={userData.investments || []} />}

                {/* CADASTRO IMPORTADO DO LEGAL ONE: associado sem o formulário completo */}
                {isImported && (
                    <Card.Root bg="gray.900" borderColor="orange.700" borderWidth={1}>
                        <Card.Body>
                            <HStack gap={2} mb={2}>
                                <Heading size="sm" color="brand.400">Cadastro importado do Legal One</Heading>
                                <Badge variant="outline" colorPalette="orange">Importado</Badge>
                            </HStack>
                            <Text fontSize="sm" color="gray.400" mb={4}>
                                Este cliente ainda não tem conta no portal. Escolha aqui o associado: ele passa a acompanhar
                                os processos agora e continua com o cliente quando ele fizer o cadastro.
                            </Text>
                            <Flex gap={3} wrap="wrap" align="flex-end">
                                <Box w={{ base: '100%', md: '320px' }}>
                                    <Field.Root>
                                        <Field.Label fontSize="sm" color="gray.400">Associado</Field.Label>
                                        <Select.Root
                                            collection={associatesCollection}
                                            value={importedAssociate ? [importedAssociate] : []}
                                            onValueChange={(d) => setImportedAssociate(d.value[0] ?? '')}
                                        >
                                            <Select.Control>
                                                <Select.Trigger bgColor="gray.800" aria-label="Associado do cadastro importado">
                                                    <Select.ValueText placeholder="Escolha o associado" />
                                                </Select.Trigger>
                                            </Select.Control>
                                            <Portal><Select.Positioner><Select.Content bg="gray.800">
                                                {associatesCollection.items.map(i => <Select.Item key={i.value} item={i}>{i.label}</Select.Item>)}
                                            </Select.Content></Select.Positioner></Portal>
                                        </Select.Root>
                                    </Field.Root>
                                </Box>
                                <Button
                                    colorPalette="brand" gap={2}
                                    disabled={!importedAssociate || (importedAssociate === userData?.referredById && processesNotWith(importedAssociate, userData?.investments ?? []).length === 0)}
                                    loading={isApplyingReferral}
                                    onClick={onSaveImportedAssociate}
                                >
                                    <Icon as={PiFloppyDisk} /> Salvar associado
                                </Button>
                            </Flex>
                        </Card.Body>
                    </Card.Root>
                )}

                {/* 2. SEGURANÇA (só quem tem conta no portal) */}
                {userData?.auth0UserId && !isImported && (
                    <Card.Root bg="gray.900" borderColor="gray.700" borderWidth={1}>
                        <Card.Body>
                            <Heading size="sm" color="brand.400" mb={4}>Segurança da Conta</Heading>
                            <HStack gap={4} wrap="wrap">
                                <Button
                                    variant="solid" colorPalette="orange" color="white" gap={2}
                                    loading={isSendingReset}
                                    onClick={async () => {
                                        setIsSendingReset(true);
                                        setResetLink(null);
                                        try {
                                            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
                                            const res = await axios.post(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${userData.auth0UserId}/password-reset`, {}, { headers: { Authorization: `Bearer ${token}` } });
                                            setResetLink(res.data.resetLink);
                                            toaster.create({ title: 'Link gerado!', description: 'Copie o link abaixo e envie ao usuário.', type: 'success' });
                                        } catch {
                                            toaster.create({ title: 'Erro ao gerar link.', type: 'error' });
                                        } finally {
                                            setIsSendingReset(false);
                                        }
                                    }}
                                >
                                    <Icon as={PiKey} /> Gerar Link de Redefinição de Senha
                                </Button>
                                <Button variant="solid" colorPalette="blue" gap={2} onClick={() => { setNewEmail(''); setConfirmEmail(''); setIsEmailDialogOpen(true); }}>
                                    <Icon as={PiEnvelope} /> Alterar E-mail
                                </Button>
                                <Button
                                    variant="solid" colorPalette="green" color="white" gap={2}
                                    loading={isVerifyingEmail}
                                    onClick={async () => {
                                        setIsVerifyingEmail(true);
                                        try {
                                            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
                                            await axios.post(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${userData?.auth0UserId}/verify-email`, {}, { headers: { Authorization: `Bearer ${token}` } });
                                            toaster.create({ title: 'E-mail verificado!', description: 'O e-mail foi marcado como verificado. O usuário pode acessar normalmente.', type: 'success' });
                                        } catch {
                                            toaster.create({ title: 'Erro ao verificar e-mail.', type: 'error' });
                                        } finally {
                                            setIsVerifyingEmail(false);
                                        }
                                    }}
                                >
                                    <Icon as={PiCheckCircle} /> Verificar E-mail Manualmente
                                </Button>
                            </HStack>
                            {resetLink && (
                                <Box mt={3} p={3} bg="orange.900/20" border="1px solid" borderColor="orange.700" borderRadius="md">
                                    <Text fontSize="xs" color="gray.400" mb={1}>Link de redefinição (válido por 5 dias):</Text>
                                    <Text fontSize="xs" color="orange.300" wordBreak="break-all">{resetLink}</Text>
                                    <Button size="xs" mt={2} colorPalette="orange" onClick={() => { navigator.clipboard.writeText(resetLink); toaster.create({ title: 'Copiado!', type: 'success' }); }}>
                                        Copiar link
                                    </Button>
                                </Box>
                            )}
                        </Card.Body>
                    </Card.Root>
                )}

                {/* DIALOG: Levar o associado da indicação para os processos */}
                <ReferralDialog
                    open={isReferralOpen}
                    mode={referralPrompt?.mode ?? 'save'}
                    associateName={referralPrompt?.associateName ?? ''}
                    processes={referralPrompt?.processes ?? []}
                    onCancel={() => setIsReferralOpen(false)}
                    onConfirm={(applyToProcesses) => {
                        // Só a primeira resposta vale: o diálogo segue na tela durante a animação de saída
                        if (!isReferralOpen || !referralPrompt) return;
                        setIsReferralOpen(false);
                        const { mode, data, associateName, processes } = referralPrompt;
                        if (referralPrompt.importedAssociateId) saveImportedAssociate(referralPrompt.importedAssociateId, associateName, applyToProcesses ? processes : []);
                        else if (mode === 'apply') applySavedReferral(associateName, processes);
                        else if (data) saveUser(data, applyToProcesses ? { associateName, processes } : null);
                    }}
                />

                {/* DIALOG: Alterar E-mail */}
                <Dialog.Root open={isEmailDialogOpen} onOpenChange={(d) => !d.open && setIsEmailDialogOpen(false)}>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content bg="gray.800" maxW={{ base: '95vw', md: 'lg' }}>
                            <Dialog.Header>
                                <Dialog.Title>Alterar E-mail do Usuário</Dialog.Title>
                                <Dialog.CloseTrigger asChild><CloseButton size="sm" /></Dialog.CloseTrigger>
                            </Dialog.Header>
                            <Dialog.Body>
                                <VStack gap={4} align="stretch">
                                    <Text fontSize="sm" color="gray.400">E-mail atual: <strong>{userData?.email}</strong></Text>
                                    <Alert.Root status="warning" borderRadius="md" fontSize="xs">
                                        <Alert.Indicator />
                                        <Alert.Description>O usuário precisará fazer login novamente com o novo e-mail. O e-mail precisará ser verificado.</Alert.Description>
                                    </Alert.Root>
                                    <Field.Root>
                                        <Field.Label>Novo E-mail</Field.Label>
                                        <Input ref={emailInputRef} type="email" bgColor="gray.700" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="novo@email.com" />
                                    </Field.Root>
                                    <Field.Root>
                                        <Field.Label>Confirmar Novo E-mail</Field.Label>
                                        <Input type="email" bgColor="gray.700" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} placeholder="novo@email.com" borderColor={confirmEmail && newEmail !== confirmEmail ? 'red.500' : 'gray.600'} />
                                        {confirmEmail && newEmail !== confirmEmail && <Field.ErrorText>Os e-mails não coincidem.</Field.ErrorText>}
                                    </Field.Root>
                                </VStack>
                            </Dialog.Body>
                            <Dialog.Footer>
                                <Button variant="solid" colorPalette="gray" onClick={() => setIsEmailDialogOpen(false)}>Cancelar</Button>
                                <Button
                                    colorPalette="blue"
                                    loading={isUpdatingEmail}
                                    disabled={!newEmail || newEmail !== confirmEmail}
                                    onClick={async () => {
                                        setIsUpdatingEmail(true);
                                        try {
                                            const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
                                            await axios.patch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/management/users/${userData.auth0UserId}/email`, { newEmail }, { headers: { Authorization: `Bearer ${token}` } });
                                            toaster.create({ title: 'E-mail atualizado!', description: 'O usuário deve fazer login com o novo e-mail.', type: 'success' });
                                            setIsEmailDialogOpen(false);
                                        } catch (err: any) {
                                            toaster.create({ title: 'Erro ao atualizar e-mail.', description: err.response?.data?.error || err.message, type: 'error' });
                                        } finally {
                                            setIsUpdatingEmail(false);
                                        }
                                    }}
                                >
                                    Confirmar Alteração
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Dialog.Root>

                <Separator borderColor="gray.700" />

                {/* BANNER: solicitação antiga, do tempo em que a edição precisava de aprovação */}
                {pendingChange && (
                    <Alert.Root status="warning" borderRadius="md">
                        <Alert.Indicator><Icon as={PiWarningCircle} /></Alert.Indicator>
                        <Alert.Content>
                            <Alert.Title>Solicitação de alteração antiga pendente</Alert.Title>
                            <Alert.Description>
                                Existe uma solicitação de edição deste perfil, enviada em{' '}
                                {new Date(pendingChange.createdAt).toLocaleString('pt-BR')}, ainda aguardando aprovação.
                                As edições agora valem na hora: ao salvar este formulário, essa solicitação é descartada.
                            </Alert.Description>
                        </Alert.Content>
                    </Alert.Root>
                )}

                {/* 2. FORMULÁRIO DE DADOS PESSOAIS */}
                <form onSubmit={handleSubmit(onSubmit)} style={{ width: '100%' }}>
                    <VStack gap={6} align="stretch">
                        <Heading as="h2" size="lg" color="brand.400">Dados Cadastrais</Heading>

                        {Object.keys(errors).length > 0 && (
                            <Alert.Root status="error" borderRadius="md">
                                <Alert.Indicator />
                                <Alert.Content>
                                    <Alert.Title>Campos obrigatórios não preenchidos</Alert.Title>
                                    <Alert.Description>Preencha os campos destacados em vermelho antes de salvar.</Alert.Description>
                                </Alert.Content>
                            </Alert.Root>
                        )}
                        {/* ... Campos de Inputs Pessoais ... */}

                        <Heading as="h2" size="md" pt={4} borderTopWidth="1px" borderColor="gray.700" mt={4}>Dados Pessoais</Heading>
                        <Field.Root invalid={!!errors.name} required>
                            <Field.Label>{isCnpj ? "Razão Social" : "Nome Completo"}</Field.Label>
                            <Input bgColor={'gray.700'} {...register("name", { required: "Nome é obrigatório" })} />
                            {errors.name && <Field.ErrorText>{errors.name.message}</Field.ErrorText>}
                        </Field.Root>
                        <SimpleGrid columns={{ base: 1, md: 3 }} gap={4}>
                            <Field.Root invalid={!!errors.cpfOrCnpj} required>
                                <Field.Label>CPF ou CNPJ</Field.Label>
                                <Controller name="cpfOrCnpj" control={control} rules={{ required: "CPF ou CNPJ é obrigatório" }} render={({ field }) => (
                                    <Input bgColor={'gray.700'} value={field.value ? maskCPFOrCNPJ(field.value) : ''} onChange={field.onChange} />
                                )} />
                                {errors.cpfOrCnpj && <Field.ErrorText>{errors.cpfOrCnpj.message}</Field.ErrorText>}
                            </Field.Root>
                            <Field.Root invalid={!!errors.rg}>
                                <Field.Label>RG</Field.Label>
                                <Input bgColor={'gray.700'} {...register("rg")} disabled={isCnpj} />
                            </Field.Root>
                            <Field.Root invalid={!!errors.birthDate}>
                                <Field.Label>Data de Nascimento</Field.Label>
                                <Input type="date" bgColor={'gray.700'} {...register("birthDate")} disabled={isCnpj} />
                            </Field.Root>
                        </SimpleGrid>

                        <SimpleGrid columns={{ base: 1, md: 3 }} gap={4}>
                            <Field.Root disabled={isCnpj}>
                                <Field.Label>Nacionalidade</Field.Label>
                                <Controller name="nationality" control={control} render={({ field }) => (
                                    <Select.Root collection={nacionalidadesCollection} value={field.value ? [field.value] : []} onValueChange={(d) => field.onChange(d.value[0])} disabled={isCnpj}>
                                        <Select.Control><Select.Trigger bgColor={'gray.700'}><Select.ValueText /></Select.Trigger></Select.Control>
                                        <Portal><Select.Positioner><Select.Content>{nacionalidadesCollection.items.map((i) => (<Select.Item item={i} key={i.value}>{i.label}</Select.Item>))}</Select.Content></Select.Positioner></Portal>
                                    </Select.Root>
                                )} />
                            </Field.Root>
                            <Field.Root disabled={isCnpj}>
                                <Field.Label>Estado Civil</Field.Label>
                                <Controller name="maritalStatus" control={control} render={({ field }) => (
                                    <Select.Root collection={estadoCivilCollection} value={field.value ? [field.value] : []} onValueChange={(d) => field.onChange(d.value[0])} disabled={isCnpj}>
                                        <Select.Control><Select.Trigger bgColor={'gray.700'}><Select.ValueText placeholder="Selecione..." /></Select.Trigger></Select.Control>
                                        <Portal><Select.Positioner><Select.Content>{estadoCivilCollection.items.map((i) => (<Select.Item item={i} key={i.value}>{i.label}</Select.Item>))}</Select.Content></Select.Positioner></Portal>
                                    </Select.Root>
                                )} />
                            </Field.Root>
                            <Field.Root disabled={isCnpj}>
                                <Field.Label>Gênero</Field.Label>
                                <Controller name="gender" control={control} render={({ field }) => (
                                    <RadioGroup.Root value={field.value} onValueChange={(d) => field.onChange(d.value)} disabled={isCnpj}>
                                        <Stack direction="row" gap={4} mt={2}>
                                            <RadioGroup.Item value="Male"><RadioGroup.ItemHiddenInput /><RadioGroup.ItemIndicator bgColor={field.value === 'Male' ? 'brand.700' : 'gray.200'} /><RadioGroup.ItemText>Masc.</RadioGroup.ItemText></RadioGroup.Item>
                                            <RadioGroup.Item value="Female"><RadioGroup.ItemHiddenInput /><RadioGroup.ItemIndicator bgColor={field.value === 'Female' ? 'brand.700' : 'gray.200'} /><RadioGroup.ItemText>Fem.</RadioGroup.ItemText></RadioGroup.Item>
                                        </Stack>
                                    </RadioGroup.Root>
                                )} />
                            </Field.Root>
                        </SimpleGrid>
                        <Field.Root disabled={isCnpj}>
                            <Field.Label>Profissão</Field.Label>
                            <Input bgColor={'gray.700'} {...register("profession")} disabled={isCnpj} />
                        </Field.Root>
                    </VStack>

                    {/* CONTATO */}
                    <VStack gap={4} align="stretch">
                        <Heading as="h2" size="md" pt={4} borderTopWidth="1px" borderColor="gray.700" mt={4}>Contato</Heading>
                        <SimpleGrid columns={{ base: 1, md: 3 }} gap={4}>
                            <Field.Root invalid={!!errors.cellPhone} required>
                                <Field.Label>Celular</Field.Label>
                                <Controller name="cellPhone" control={control} rules={{ required: "Celular é obrigatório" }} render={({ field }) => (
                                    <Input bgColor={'gray.700'} value={field.value ? maskPhone(field.value) : ''} onChange={field.onChange} />
                                )} />
                                {errors.cellPhone && <Field.ErrorText>{errors.cellPhone.message}</Field.ErrorText>}
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>Telefone Fixo</Field.Label>
                                <Controller name="phone" control={control} render={({ field }) => (
                                    <Input bgColor={'gray.700'} value={field.value ? maskPhone(field.value) : ''} onChange={field.onChange} />
                                )} />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>E-mail Informativo</Field.Label>
                                <Input type="email" bgColor={'gray.700'} {...register("infoEmail")} />
                            </Field.Root>
                        </SimpleGrid>
                        <Fieldset.Root>
                            <Fieldset.Legend>Preferência de Contato</Fieldset.Legend>
                            <CheckboxGroup
                                value={contactPreference.field.value}
                                onValueChange={contactPreference.field.onChange}
                                name={contactPreference.field.name}
                            >
                                <Fieldset.Content display="flex" flexDirection="row" flexWrap="wrap" gap={4} mt={1}>
                                    {['WhatsApp', 'E-mail', 'Telefone', 'SMS'].map(opt => (
                                        <Checkbox.Root key={opt} value={opt}>
                                            <Checkbox.HiddenInput />
                                            <Checkbox.Control bgColor={'gray.100'} color={'black'} />
                                            <Checkbox.Label>{opt}</Checkbox.Label>
                                        </Checkbox.Root>
                                    ))}
                                </Fieldset.Content>
                            </CheckboxGroup>
                        </Fieldset.Root>
                    </VStack>

                    {/* INDICAÇÃO */}
                    <VStack gap={4} align="stretch">
                        <Heading as="h2" size="md" pt={4} borderTopWidth="1px" borderColor="gray.700" mt={4}>Indicação (Associado)</Heading>
                        <Text fontSize="sm" color="gray.400">
                            Registra quem indicou o cliente. O associado que acompanha cada processo fica na carteira (Gerenciar Carteira).
                            Ao trocar a indicação por um associado cadastrado, você pode levá-lo também para os processos.
                        </Text>
                        <Controller name="unknownAssociate" control={control} render={({ field }) => (
                            <Checkbox.Root checked={field.value} onCheckedChange={(d) => field.onChange(Boolean(d.checked))} mb={2}>
                                <Checkbox.HiddenInput />
                                <Checkbox.Control bgColor={'gray.100'} color={'black'} />
                                <Checkbox.Label>Associado não cadastrado / Manual</Checkbox.Label>
                            </Checkbox.Root>
                        )} />
                        {unknownAssociate ? (
                            <Field.Root>
                                <Field.Label>Nome do Associado</Field.Label>
                                <Input bgColor={'gray.700'} {...register("manualReferral")} />
                            </Field.Root>
                        ) : (
                            <Controller name="referredById" control={control} render={({ field }) => (
                                <Field.Root>
                                    <Field.Label>Selecionar Associado</Field.Label>
                                    <Select.Root collection={associatesCollection} value={field.value ? [field.value] : []} onValueChange={(d) => field.onChange(d.value[0])}>
                                        <Select.Control><Select.Trigger bgColor={'gray.700'}><Select.ValueText placeholder="Selecione..." /></Select.Trigger></Select.Control>
                                        <Portal><Select.Positioner><Select.Content>{associatesCollection.items.map((i) => (<Select.Item key={i.value} item={i}>{i.label}</Select.Item>))}</Select.Content></Select.Positioner></Portal>
                                    </Select.Root>
                                </Field.Root>
                            )} />
                        )}
                        {savedReferral && processesOutside.length > 0 && (
                            <Alert.Root status="info" borderRadius="md" alignItems="center" flexWrap="wrap" gap={3}>
                                <Alert.Indicator />
                                <Alert.Content flex="1" minW="200px">
                                    <Alert.Description fontSize="sm">
                                        {processesOutside.length === 1
                                            ? '1 processo do cliente não está'
                                            : `${processesOutside.length} processos do cliente não estão`} com {savedReferral.label}, o associado da indicação.
                                    </Alert.Description>
                                </Alert.Content>
                                <Button
                                    type="button" size="sm" variant="outline" colorPalette="brand" loading={isApplyingReferral}
                                    onClick={() => openReferralPrompt({ mode: 'apply', associateName: savedReferral.label, processes: processesOutside })}
                                >
                                    Levar a indicação para os processos
                                </Button>
                            </Alert.Root>
                        )}
                    </VStack>

                    {/* ENDEREÇOS */}
                    <VStack gap={4} align="stretch">
                        <Heading as="h2" size="md" pt={4} borderTopWidth="1px" borderColor="gray.700" mt={4}>Endereço Residencial</Heading>
                        <AddressBlock type="residential" control={control as any} register={register as any} errors={errors} watch={watch} setValue={setValue as any} />
                    </VStack>
                    <VStack gap={4} align="stretch">
                        <Heading as="h2" size="md" pt={4} borderTopWidth="1px" borderColor="gray.700" mt={4}>Endereço Comercial</Heading>
                        <Controller name="useCommercialAddress" control={control} render={({ field }) => (
                            <Checkbox.Root checked={field.value} onCheckedChange={(d) => field.onChange(Boolean(d.checked))}>
                                <Checkbox.HiddenInput />
                                <Checkbox.Control bgColor={'gray.100'} color={'black'} />
                                <Checkbox.Label>O endereço comercial é diferente</Checkbox.Label>
                            </Checkbox.Root>
                        )} />
                        {useCommercialAddress && <AddressBlock type="commercial" control={control as any} register={register as any} errors={errors} watch={watch} setValue={setValue as any} isDisabled={!useCommercialAddress} />}
                    </VStack>

                    {/* ================================================================= */}
                    {/* SEÇÃO DE DOCUMENTOS (VIEW & DELETE & UPLOAD)                      */}
                    {/* ================================================================= */}
                    <VStack gap={4} align="stretch">
                        <Heading as="h2" size="md" pt={4} borderTopWidth="1px" borderColor="gray.700" mt={4}>Documentos do Usuário</Heading>

                        {/* LISTA DE DOCUMENTOS EXISTENTES */}
                        {personalDocuments.length === 0 ? (
                            <Text color="gray.500">Nenhum documento anexado.</Text>
                        ) : (
                            <VStack align="stretch" gap={2}>
                                {personalDocuments.map((url, index) => {
                                    const fileName = decodeURIComponent(url.split('/').pop()?.split('-').pop() || `Documento ${index + 1}`);

                                    return (
                                        <HStack key={index} justify="space-between" p={3} bg="gray.800" borderRadius="md" borderWidth="1px" borderColor="gray.700">
                                            <HStack gap={3} minW={0} flex={1}>
                                                <Icon as={PiFilePdf} color="red.400" boxSize={6} flexShrink={0} />
                                                <Text fontWeight="medium" truncate maxW={{ base: '140px', md: '300px' }}>{fileName}</Text>
                                            </HStack>
                                            <HStack>
                                                <Button
                                                    size="xs"
                                                    variant='solid'
                                                    colorPalette="blue"
                                                    onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
                                                    type="button"
                                                >
                                                    <Icon as={PiEye} /> Visualizar
                                                </Button>
                                                <IconButton
                                                    aria-label="Excluir documento"
                                                    size="xs"
                                                    colorPalette="red"
                                                    variant="solid"
                                                    type="button"
                                                    onClick={() => handleDeleteDocument(index)}
                                                >
                                                    <Icon as={PiTrash} />
                                                </IconButton>
                                            </HStack>
                                        </HStack>
                                    );
                                })}
                            </VStack>
                        )}

                        {/* UPLOAD DE NOVOS DOCUMENTOS */}
                        <Field.Root>
                            <Field.Label>Adicionar Novos Documentos Pessoais</Field.Label>
                            <FileUpload.Root key={uploadFieldKey} accept={[".pdf", ".jpg", ".jpeg", ".png"]} maxFiles={6} >
                                <FileUpload.HiddenInput  {...register("personalDocuments")} />
                                <FileUpload.Trigger asChild>
                                    <Flex bg={'brand.400'} color={'black'} p={2} alignItems={'center'} cursor={'pointer'} _hover={{ bgColor: 'brand.600', color: 'white' }} gap={2} borderRadius={4}>
                                        <Icon as={PiUploadSimple} />
                                        Anexar Documentos
                                    </Flex>
                                </FileUpload.Trigger>
                                <FileUpload.List />
                            </FileUpload.Root>
                            <Field.HelperText>PDF, JPG ou PNG, até 10 MB cada. Os arquivos são enviados ao salvar o cadastro.</Field.HelperText>
                        </Field.Root>
                    </VStack>
                    {/* ================================================================= */}

                    <Button type="submit" colorPalette="green" size="lg" loading={isSubmitting} gap={2} alignSelf="stretch" mt={8}>
                        <Icon as={PiFloppyDisk} />
                        Salvar Alterações
                    </Button>
                </form>

                <AdminStagingDocumentsSection userId={userId} />
            </VStack>
        </Flex>
    );
}