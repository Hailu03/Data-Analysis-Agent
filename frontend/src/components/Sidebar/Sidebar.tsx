import styles from './Sidebar.module.css';
import {
    MessageSquare,
    Database,
    Layers,
    BarChart2,
    User,
    Settings,
} from 'lucide-react';
import { useTranslation, type TranslationKey } from '../../hooks/useTranslation';

const SECTIONS: { labelKey: TranslationKey, items: { id: string, icon: any, labelKey: TranslationKey }[] }[] = [
    {
        labelKey: 'sidebar.app',
        items: [
            { id: 'chat', icon: MessageSquare, labelKey: 'nav.chat' },
            { id: 'datasources', icon: Database, labelKey: 'nav.datasources' },
            { id: 'semantic', icon: Layers, labelKey: 'nav.semantic' },
            { id: 'charts', icon: BarChart2, labelKey: 'nav.charts' },
        ],
    },
    {
        labelKey: 'sidebar.system',
        items: [
            { id: 'account', icon: User, labelKey: 'nav.account' },
            { id: 'settings', icon: Settings, labelKey: 'nav.settings' },
        ],
    },
];

interface SidebarProps {
    activePage: string;
    onPageChange: (page: string) => void;
}

export default function Sidebar({ activePage, onPageChange }: SidebarProps) {
    const { t } = useTranslation();

    return (
        <aside className={styles.sidebar}>
            {SECTIONS.map((section, si) => (
                <div key={si} className={si === 0 ? styles.section : `${styles.section} ${styles.bottom}`}>
                    <div className={styles.sectionLabel}>{t(section.labelKey)}</div>
                    {section.items.map(({ id, icon: Icon, labelKey }) => (
                        <button
                            key={id}
                            className={`${styles.item} ${activePage === id ? styles.active : ''}`}
                            onClick={() => onPageChange(id)}
                        >
                            <Icon size={16} />
                            {t(labelKey)}
                        </button>
                    ))}
                </div>
            ))}
        </aside>
    );
}
