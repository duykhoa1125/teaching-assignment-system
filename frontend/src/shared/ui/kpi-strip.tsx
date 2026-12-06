import type { ReactNode } from 'react';
import { Icon } from '@/shared/ui/icon';
import type { PrototypeIconName } from '@/shared/ui/prototype-glyphs';
import styles from './kpi-strip.module.css';

export interface KpiSegment {
    key: string;
    value: number;
    color: string;
}

export interface KpiStripItem {
    key: string;
    label: string;
    iconName: PrototypeIconName;
    value: string | number;
    unit?: string;
    compactUnit?: boolean;
    foot: ReactNode;
    footTone?: 'default' | 'warn';
    segments?: readonly KpiSegment[];
}

function segmentPercent(value: number, total: number): number {
    if (total <= 0 || value <= 0) return 0;
    return Math.min(100, Math.max(0, (value / total) * 100));
}

function RatioBar({ parts }: { parts: readonly KpiSegment[] }) {
    const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
    const visibleParts = parts.filter(
        (part) => part.value > 0 && part.color !== 'var(--soft)',
    );
    return (
        <div className={styles.microWrap} aria-hidden="true">
            <div className={styles.micro}>
                {visibleParts.map((part) => (
                    <i
                        key={part.key}
                        className={styles.microSegment}
                        style={{
                            width: `${segmentPercent(part.value, total)}%`,
                            background: part.color,
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

/** Unified horizontal 4-cell KPI strip shared across Admin and Coordinator overviews. */
export function KpiStrip({
    items,
    ariaLabel,
    className,
}: {
    items: readonly KpiStripItem[];
    ariaLabel?: string;
    className?: string;
}) {
    return (
        <section
            className={[styles.strip, className].filter(Boolean).join(' ')}
            aria-label={ariaLabel}
        >
            {items.map((item) => (
                <article key={item.key} className={styles.item}>
                    <div className={styles.top}>
                        <span>{item.label}</span>
                        <span className={styles.icon} aria-hidden="true">
                            <Icon name={item.iconName} />
                        </span>
                    </div>
                    <div className={styles.value}>
                        {item.value}
                        {item.unit ? (
                            <span
                                className={[
                                    styles.unit,
                                    item.compactUnit ? styles.unitCompact : '',
                                ]
                                    .filter(Boolean)
                                    .join(' ')}
                            >
                                {item.unit}
                            </span>
                        ) : null}
                    </div>
                    <div
                        className={[
                            styles.foot,
                            item.footTone === 'warn' ? styles.footWarn : '',
                        ]
                            .filter(Boolean)
                            .join(' ')}
                    >
                        {item.foot}
                    </div>
                    {item.segments ? <RatioBar parts={item.segments} /> : null}
                </article>
            ))}
        </section>
    );
}
