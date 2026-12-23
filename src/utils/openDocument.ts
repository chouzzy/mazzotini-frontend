import axios from 'axios';
import type { Auth0ContextInterface } from '@auth0/auth0-react';
import { toaster } from '@/components/ui/toaster';

/**
 * Abre o arquivo em outra aba. O navegador só deixa abrir uma aba até alguns segundos depois do
 * clique: se o link demorou mais que isso, a aba seria bloqueada sem aviso, e o usuário recebe um
 * botão para abrir.
 */
export function openDocument(url?: string | null) {
    if (!url) {
        toaster.create({ title: 'Documento indisponível', description: 'Fale com o escritório.', type: 'error' });
        return;
    }
    const open = () => { window.open(url, '_blank', 'noopener,noreferrer'); };
    if (navigator.userActivation?.isActive === false) {
        toaster.create({
            title: 'O documento está pronto',
            type: 'success',
            duration: 60000,
            closable: true,
            action: { label: 'Abrir documento', onClick: open },
        });
        return;
    }
    open();
}

/** Pede ao backend o link do documento, que é gerado na hora e pode demorar alguns segundos, e abre. */
export async function openGeneratedDocument(documentId: string, getAccessTokenSilently: Auth0ContextInterface['getAccessTokenSilently']) {
    try {
        const token = await getAccessTokenSilently({ authorizationParams: { audience: process.env.NEXT_PUBLIC_API_AUDIENCE! } });
        const res = await axios.get<{ url?: string }>(
            `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/documents/${documentId}/download-url`,
            { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.data?.url) throw new Error('resposta sem o link');
        openDocument(res.data.url);
    } catch (error: any) {
        toaster.create({
            title: 'Não foi possível abrir o documento',
            description: error?.response?.data?.error || 'Tente novamente em alguns instantes.',
            type: 'error',
        });
    }
}
