import { Link } from 'react-router';
import { activeHomePath } from '@/features/session/roles';
import { useSession } from '@/features/session/use-session';
import { APP_CAPABILITIES } from '@/shared/config/capabilities';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageHeadingContent } from '@/shared/ui/page-heading-content';

export function NotFoundPage() {
    const { account, role } = useSession();
    const homePath = activeHomePath(account, role, APP_CAPABILITIES);
    return (
        <>
            <PageHeadingContent pageTitle="Không tìm thấy trang">
                <div className="page-heading">
                    <p className="eyebrow">404</p>
                    <h1>Không tìm thấy trang</h1>
                </div>
            </PageHeadingContent>
            <EmptyState
                illustration="not-found"
                title="Đường dẫn không tồn tại"
                action={
                    <Link className="btn primary" to={homePath}>
                        Về không gian của tôi
                    </Link>
                }
            >
                <p>
                    Đường dẫn này không tồn tại. Bạn có thể quay lại trang chính
                    để tiếp tục.
                </p>
            </EmptyState>
        </>
    );
}
