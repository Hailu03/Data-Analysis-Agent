import styles from './DbCard.module.css';
import type { DbEngineInfo } from '../../types/datasource';

interface DbCardProps {
    engine: DbEngineInfo;
    selected: boolean;
    onClick: () => void;
}

export default function DbCard({ engine, selected, onClick }: DbCardProps) {
    return (
        <button
            className={`${styles.card} ${selected ? styles.selected : ''}`}
            onClick={onClick}
            type="button"
        >
            <div className={styles.logo} style={{ background: engine.color }}>
                {engine.emoji}
            </div>
            <div className={styles.name}>{engine.name}</div>
            <div className={styles.tag}>{engine.tag}</div>
        </button>
    );
}
