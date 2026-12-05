import {
    StateIllustration,
    type StateIllustrationKind,
} from '@/shared/ui/state-illustration';
import { Skeleton } from '@/shared/ui/skeleton';
import type { ReactNode } from 'react';
import { PageHeadingContent } from '@/shared/ui/page-heading-content';
import { Icon } from '@/shared/ui/icon';
import { PortraitAvatar } from '@/shared/ui/portrait-avatar';
import type { PrototypeIconName } from '@/shared/ui/prototype-glyphs';
import { useSession } from './use-session';
import { accountPortraitSpec, resolveMockSchoolLabel } from './roles';
import type { AuthAccount } from './types';

export type PillTone = '' | 'gray' | 'amber' | 'red' | 'purple';

/** Text-only status pill; user-requested removal of the prototype's leading dot. */
export function PillBadge({
    label,
    tone = '',
}: {
    label: string | number;
    tone?: PillTone;
    dot?: boolean; // Compatibility for existing callers; no dot is rendered.
}) {
    return <span className={tone ? `pill ${tone}` : 'pill'}>{label}</span>;
}

/** Page header shared by Admin, Teacher, and Settings workspaces. */
export function RolePageHeader({
    title,
    description,
    actions,
    roundLabel,
    contextLabel,
}: {
    title: string;
    description: string;
    actions?: ReactNode;
    illustration?: StateIllustrationKind;
    roundLabel?: string;
    contextLabel?: string;
}) {
    const { isMockMode, account, activeContext } = useSession();
    const round = activeContext?.round ?? (isMockMode ? 'PC-01' : 'TASS');
    const scopeLabel = !isMockMode
        ? account && account.school_id > 0
            ? (activeContext?.school ?? `Trường #${account.school_id}`)
            : 'TÀI KHOẢN CÁ NHÂN'
        : account && account.school_id > 0
          ? (activeContext?.school ?? resolveMockSchoolLabel(account.school_id))
          : 'TÀI KHOẢN CÁ NHÂN';

    return (
        <div className="page-heading">
            <PageHeadingContent pageTitle={title} description={description}>
                <div>
                    <div className="eyebrow">
                        <span className="section-index">
                            {roundLabel ?? round}
                        </span>
                        <span>/</span>
                        <span>{contextLabel ?? scopeLabel}</span>
                    </div>
                    <h1>{title}</h1>
                    {description ? (
                        <p className="subtitle">{description}</p>
                    ) : null}
                </div>
            </PageHeadingContent>
            {actions ? <div className="flex">{actions}</div> : null}
        </div>
    );
}

/** Shared person identity chip (`.person-identity`) matching prototype `mvpPerson`. */
export function PersonIdentity({
    name,
    portraitKey,
    colorIndex = 0,
    detail,
    compact = false,
}: {
    name: string;
    portraitKey: 'manager' | number;
    colorIndex?: number;
    detail?: string;
    compact?: boolean;
}) {
    return (
        <span
            className={
                compact
                    ? 'person-identity person-identity-compact'
                    : 'person-identity'
            }
        >
            <PortraitAvatar portraitKey={portraitKey} colorIndex={colorIndex} />
            <span className="person-identity-copy">
                <strong>{name}</strong>
                {detail ? <small>{detail}</small> : null}
            </span>
        </span>
    );
}

function hashName(name: string): number {
    const key = name.trim().normalize('NFC').toLocaleLowerCase('vi');
    let hash = 0;
    for (const ch of key) {
        hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
    }
    return hash;
}

/** Resolves an audit/activity actor into either a system caption or `PersonIdentity`. */
export function ActorIdentity({
    actor,
    accounts,
    compact = true,
}: {
    actor: string;
    accounts?: readonly AuthAccount[];
    compact?: boolean;
}) {
    if (!actor) {
        return <span className="muted">Chưa ghi nhận</span>;
    }
    if (/^(Dữ liệu|Chuyển đổi|Hệ thống|Studio|Demo|Chưa)/i.test(actor)) {
        return <span className="person-system">{actor}</span>;
    }
    const normalized = actor.trim().normalize('NFC').toLocaleLowerCase('vi');
    const matched = accounts?.find(
        (item) =>
            item.display_name
                .trim()
                .normalize('NFC')
                .toLocaleLowerCase('vi') === normalized,
    );
    if (matched) {
        const spec = accountPortraitSpec(matched);
        return (
            <PersonIdentity
                name={actor}
                portraitKey={spec.portraitKey}
                colorIndex={spec.colorIndex}
                compact={compact}
            />
        );
    }
    const hash = hashName(actor);
    return (
        <PersonIdentity
            name={actor}
            portraitKey={(hash % 12) + 1}
            colorIndex={hash % 6}
            compact={compact}
        />
    );
}

const STATE_SYMBOLS: Record<
    'empty' | 'search' | 'error' | 'success' | 'loading',
    PrototypeIconName
> = {
    empty: 'book',
    search: 'search',
    error: 'warning',
    success: 'check',
    loading: 'spark',
};

/** Status/empty card matching prototype `stateCard(kind, title, detail, buttons)`. */
export function RoleStateCard({
    kind,
    title,
    detail,
    actions,
    illustration,
    icon,
}: {
    kind: 'empty' | 'search' | 'error' | 'success' | 'loading';
    title: string;
    detail: string;
    actions?: ReactNode;
    illustration?: StateIllustrationKind;
    icon?: PrototypeIconName;
}) {
    if (kind === 'loading') {
        return (
            <div role="status" aria-busy="true" style={{ padding: '20px' }}>
                <span className="sr-only">
                    {title} {detail}
                </span>
                <Skeleton />
            </div>
        );
    }
    return (
        <div
            className={`state-card state-${kind}`}
            role={kind === 'error' ? 'alert' : undefined}
        >
            {illustration && kind === 'empty' ? (
                <StateIllustration kind={illustration} />
            ) : (
                <span className="state-symbol">
                    <Icon name={icon ?? STATE_SYMBOLS[kind]} />
                </span>
            )}
            <h3>{title}</h3>
            <p>{detail}</p>
            {actions ? <div className="state-actions">{actions}</div> : null}
        </div>
    );
}
