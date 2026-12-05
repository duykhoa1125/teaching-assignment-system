import { Link } from 'react-router';
import { formatValidationStatus } from '@/shared/ui/format';
import { Icon } from '@/shared/ui/icon';
import {
    badgeStatusForIssue,
    formatReadinessCopy,
    formatReadinessIssueCode,
    resolveIssueTarget,
} from './model';
import type { ReadinessIssue as Issue } from './types';
import { roundPath } from './round-navigation';

export function ReadinessIssue({
    issue,
    roundId,
    contextId,
}: {
    issue: Issue;
    roundId?: number;
    contextId?: string;
}) {
    const badge = badgeStatusForIssue(issue);
    const target = resolveIssueTarget(issue);
    return (
        <article className="mvp-check-result preparation-readiness-issue">
            <div>
                <span className="mvp-code" title={issue.code}>
                    {formatReadinessIssueCode(issue.code)}
                </span>
                <br />
                <span className={`mvp-status ${badge}`}>
                    {formatValidationStatus(badge)}
                </span>
            </div>
            <div>
                <h3>{formatReadinessCopy(issue.message)}</h3>
                <p>{formatReadinessCopy(issue.suggestion)}</p>
            </div>
            <Link
                to={
                    contextId
                        ? roundPath(target.path, roundId, contextId)
                        : target.path
                }
                className="btn small"
            >
                {target.label}
                <Icon name="arrow" />
            </Link>
        </article>
    );
}
