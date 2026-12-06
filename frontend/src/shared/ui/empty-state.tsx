import {
    StateIllustration,
    type StateIllustrationKind,
} from './state-illustration';
import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { Icon } from './icon';
import styles from './empty-state.module.css';

type EmptyStateProps = {
    title: string;
    children: ReactNode;
    action?: ReactNode;
    illustration?: StateIllustrationKind;
    embedded?: boolean;
};
export function EmptyState({
    title,
    children,
    action,
    illustration,
    embedded = false,
}: EmptyStateProps) {
    const content = (
        <>
            {illustration ? (
                <StateIllustration kind={illustration} />
            ) : (
                <div
                    className={`${styles.symbol} icon-surface`}
                    aria-hidden="true"
                >
                    <Icon glyph={Inbox} size={24} />
                </div>
            )}
            {embedded ? <h3>{title}</h3> : <h2>{title}</h2>}
            <div className={styles.description}>{children}</div>
            {action && <div className={styles.action}>{action}</div>}
        </>
    );

    if (embedded) {
        return <div className={styles.embedded}>{content}</div>;
    }

    return <section className={styles.panel}>{content}</section>;
}
