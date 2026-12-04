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
                    Phân hệ này thuộc Giai đoạn 2 và hiện chỉ mở đầy đủ trong
                    chế độ mô phỏng (<code>VITE_DATA_SOURCE=mock</code>). Khi
                    nối backend thật, các luồng Giai đoạn 1 như Chuẩn bị dữ
                    liệu, Tiền kiểm, Sinh đề xuất và Không gian phân công vẫn
                    hoạt động bình thường.
                </>
            )}
        </EmptyState>
    );
}
