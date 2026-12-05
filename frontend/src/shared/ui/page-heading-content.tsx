import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icon';
import { PageHeadingTarget } from './page-heading-context';

/** Show page heading inline standalone, or project its guidance into a compact (?) tooltip in the header. */
export function PageHeadingContent({
    pageTitle,
    description,
    children,
}: {
    pageTitle?: string;
    description?: string;
    children?: ReactNode;
}) {
    const target = useContext(PageHeadingTarget);
    if (!target) {
        return children ?? null;
    }

    const guidance = description?.trim();
    if (!guidance) {
        return null;
    }

    return createPortal(
        <button
            type="button"
            className="header-help-btn"
            title={guidance}
            aria-label={
                pageTitle
                    ? `Hướng dẫn trang ${pageTitle}: ${guidance}`
                    : `Hướng dẫn trang: ${guidance}`
            }
        >
            <Icon name="help" size={16} />
        </button>,
        target,
    );
}
