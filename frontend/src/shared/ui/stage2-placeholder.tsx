import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { EmptyState } from './empty-state';
import type { StateIllustrationKind } from './state-illustration';

type Stage2PlaceholderProps = {
    title: string;
    description?: ReactNode;
    actionTo?: string;
    actionLabel?: string;
    illustration?: StateIllustrationKind;
};

export function Stage2Placeholder({
    title,
    description,
    actionTo = '/assignment',
    actionLabel = 'Mở Không gian phân công',
    illustration,
}: Stage2PlaceholderProps) {
    return (
        <EmptyState
            title={title}
            illustration={illustration}
            action={
                actionTo && actionLabel ? (
                    <Link to={actionTo} className="btn">
                        {actionLabel}
                    </Link>
                ) : undefined
            }
        >
            {description ?? (
                <>
                    Tính năng này đang được hoàn thiện cho giai đoạn tiếp theo.
                    Các chức năng chuẩn bị dữ liệu, phân công, kiểm tra và quản
                    lý tài khoản hiện đã sẵn sàng sử dụng.
                </>
            )}
        </EmptyState>
    );
}
