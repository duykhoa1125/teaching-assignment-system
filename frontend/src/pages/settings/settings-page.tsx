import { Link } from 'react-router';
import { AccountSecuritySection } from '@/features/session/account-security-section';
import { RolePageHeader, PillBadge } from '@/features/session/role-ui';
import {
    accountPortraitSpec,
    resolveMockSchoolLabel,
    roleDefinitions,
} from '@/features/session/roles';
import { useSession } from '@/features/session/use-session';
import { Icon } from '@/shared/ui/icon';
import { PortraitAvatar } from '@/shared/ui/portrait-avatar';
import { useToast } from '@/shared/ui/toast-context';
import './settings-page.css';

export function SettingsPage() {
    const { isMockMode, account, role, activeContext, setModal, logout } =
        useSession();
    const notify = useToast();

    if (!account) {
        return (
            <>
                <RolePageHeader
                    title="Hồ sơ & cài đặt"
                    description="Thông tin tài khoản, bảo mật định danh và phiên làm việc hiện tại."
                />
                <p>
                    <Link to="/login" className="btn primary">
                        Đăng nhập
                    </Link>
                </p>
            </>
        );
    }

    const spec = accountPortraitSpec(account);
    const hasMultiRole = account.roles.length > 1;
    const scopeSummary =
        account.manager_scopes.length > 0
            ? account.manager_scopes
                  .map(
                      (scope) =>
                          `Khối ${scope.grade_code} (${scope.year_code})`,
                  )
                  .join(', ')
            : 'Toàn trường / theo vai trò';

    return (
        <>
            <RolePageHeader
                title="Hồ sơ & cài đặt"
                description="Thông tin tài khoản, bảo mật định danh và phiên làm việc hiện tại."
            />
            <div className="role-module-grid settings-module-grid">
                <section className="panel role-module account-settings">
                    <h2>Hồ sơ cá nhân</h2>
                    <div className="account-portrait">
                        <PortraitAvatar
                            portraitKey={spec.portraitKey}
                            colorIndex={spec.colorIndex}
                        />
                        <div>
                            <h3>{account.display_name}</h3>
                            <p>{account.login_name}</p>
                            {isMockMode ? (
                                <button
                                    type="button"
                                    className="btn small"
                                    onClick={() =>
                                        notify({
                                            title: 'Chức năng cập nhật ảnh đại diện cá nhân đang được hoàn thiện.',
                                            tone: 'info',
                                        })
                                    }
                                >
                                    <Icon name="edit" />
                                    Đổi ảnh đại diện
                                </button>
                            ) : null}
                        </div>
                    </div>
                    <div className="setting-row">
                        <span>Vai trò đang dùng</span>
                        <PillBadge
                            label={roleDefinitions[role].label}
                            tone="gray"
                        />
                    </div>
                    <div className="setting-row">
                        <span>Email cá nhân</span>
                        <strong>{account.email ?? 'Chưa liên kết'}</strong>
                    </div>
                    <div className="setting-row">
                        <span>Phạm vi trường</span>
                        <strong>
                            {account.school_id > 0
                                ? (activeContext?.school ??
                                  (isMockMode
                                      ? resolveMockSchoolLabel(
                                            account.school_id,
                                        )
                                      : `Trường #${account.school_id}`))
                                : 'Chưa được gán'}
                        </strong>
                    </div>
                    {account.manager_scopes.length > 0 ? (
                        <div className="setting-row">
                            <span>Phạm vi khối / năm học</span>
                            <strong>{scopeSummary}</strong>
                        </div>
                    ) : null}
                </section>

                <section className="panel role-module">
                    <h2>Phiên làm việc</h2>
                    <div className="setting-row">
                        <span>Hết phiên khi không hoạt động</span>
                        <strong>30 phút</strong>
                    </div>
                    <div className="role-settings-actions">
                        <button
                            type="button"
                            className="btn"
                            onClick={() => setModal('session')}
                        >
                            <Icon name="shield" />
                            Phiên &amp; quyền truy cập
                        </button>
                        {hasMultiRole ? (
                            <button
                                type="button"
                                className="btn"
                                onClick={() => setModal('switcher')}
                            >
                                Chuyển vai trò
                            </button>
                        ) : null}
                        <button
                            type="button"
                            className="btn danger"
                            onClick={() => void logout('logout')}
                        >
                            <Icon name="logout" />
                            Đăng xuất
                        </button>
                    </div>
                </section>
            </div>
            <AccountSecuritySection />
        </>
    );
}
