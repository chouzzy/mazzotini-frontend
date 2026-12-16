import {
    PiHouseDuotone, PiChartPieSlice, PiScales, PiList,
    PiUser, PiUsers, PiFolderFill, PiUsersThree, PiGear, PiFolderOpen, PiBell, PiClipboardText,
} from "react-icons/pi";
import { IconType } from "react-icons";

interface SideBarItem {
    name: string;
    icon: IconType;
    href: string;
    roles?: string[];
    hideForRoles?: string[];
    /** Aparece também para o associado que tem créditos próprios, sem trocar de modo. */
    showForOwnCredits?: boolean;
}

const SideBarItems: SideBarItem[] = [
    // Visível para todos
    { name: 'Home',             icon: PiHouseDuotone,   href: '/' },

    // Dashboard: clientes/admin/operator veem o padrão, associado vê o próprio
    { name: 'Dashboard',        icon: PiChartPieSlice,  href: '/dashboard',               hideForRoles: ['ASSOCIATE'] },
    { name: 'Dashboard',        icon: PiChartPieSlice,  href: '/associado/dashboard',     roles: ['ASSOCIATE'] },

    // Itens exclusivos de INVESTOR / ADMIN / OPERATOR
    { name: 'Pastas',           icon: PiFolderFill,     href: '/pastas',                  hideForRoles: ['ASSOCIATE'] },
    { name: 'Meus Processos',   icon: PiScales,         href: '/processos',               hideForRoles: ['ASSOCIATE'], showForOwnCredits: true },
    { name: 'Novo Processo',    icon: PiList,            href: '/processos/novo',          roles: ['ADMIN', 'OPERATOR'] },

    // Área exclusiva do ASSOCIATE
    { name: 'Meus Clientes',    icon: PiUsersThree,     href: '/associado',               roles: ['ASSOCIATE'] },

    // Documentos financeiros — INVESTOR e o associado que tem créditos próprios (não admin)
    { name: 'Meus Documentos',  icon: PiFolderOpen,      href: '/meus-documentos',          roles: ['INVESTOR'], showForOwnCredits: true },

    // Visível para todos
    { name: 'Meu Perfil',       icon: PiUser,            href: '/perfil' },

    // Restrito a ADMIN (as rotas de gestão de usuários são só de admin)
    { name: 'Usuários',         icon: PiUsers,           href: '/gestao/usuarios',         roles: ['ADMIN'] },
    { name: 'Notificações',     icon: PiBell,            href: '/gestao/notificacoes',     roles: ['ADMIN'] },
    { name: 'Controladoria',    icon: PiClipboardText,   href: '/gestao/controladoria',    roles: ['ADMIN'] },
    { name: 'Configurações',    icon: PiGear,            href: '/configuracoes',            roles: ['ADMIN'] },
];

/** Itens do menu para o papel. `isDualRole`: associado que também tem créditos próprios. */
function getVisibleSideBarItems(role: string | undefined, viewMode: 'associate' | 'client', isDualRole: boolean) {
    // O modo "Cliente" fica guardado no navegador: só vale para quem tem o botão de voltar (dual-role)
    const effectiveRole = (role === 'ASSOCIATE' && isDualRole && viewMode === 'client') ? 'INVESTOR' : role;

    return SideBarItems.filter(item => {
        if (item.showForOwnCredits && role === 'ASSOCIATE' && isDualRole) return true;
        if (item.roles && (!effectiveRole || !item.roles.includes(effectiveRole))) return false;
        if (item.hideForRoles && effectiveRole && item.hideForRoles.includes(effectiveRole)) return false;
        return true;
    });
}

export { SideBarItems, getVisibleSideBarItems };
