import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, CheckCircle2, Circle, CircleDashed, Folder, Inbox, ListTodo } from 'lucide-react';
import { labels, statuses } from './api';
import { Badge, EmptyState, Heading, Resource } from './components';
import { useResource } from './hooks';

const StatusChart = lazy(() => import('./status-chart'));
const statusIcons = { OPEN: Circle, IN_PROGRESS: CircleDashed, RESOLVED: CheckCircle2 };

export function Dashboard() {
  const resource = useResource('/dashboard/stats');
  return (
    <>
      <Heading eyebrow="Workspace overview" title="Dashboard" description="Monitor issue progress across your projects.">
        <Link className="button primary" to="/projects">View projects <ArrowRight aria-hidden="true" /></Link>
      </Heading>
      <Resource resource={resource}>{(stats) => <DashboardContent stats={stats} />}</Resource>
    </>
  );
}

function DashboardContent({ stats: { totalProjects, totalIssues, byStatus } }) {
  const metrics = [
    { label: 'Projects', count: totalProjects, icon: Folder },
    { label: 'Total issues', count: totalIssues, icon: ListTodo },
    ...statuses.map((status) => ({ label: labels[status], count: byStatus[status], icon: statusIcons[status], status })),
  ];
  const completion = totalIssues ? Math.round(byStatus.RESOLVED / totalIssues * 100) : 0;
  return (
    <>
      <dl className="stats">
        {metrics.map(({ label, count, icon: Icon, status }) => (
          <div className="panel stat" key={label}>
            <dt>
              <span className={`stat-icon${status ? ` tone-${status.toLowerCase()}` : ''}`}><Icon aria-hidden="true" /></span>
              {label}
            </dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      {totalIssues > 0 ? (
        <div className="dashboard-grid">
          <section className="panel chart">
            <h2>Issues by status</h2>
            <p className="muted">Current distribution across your projects.</p>
            <Suspense fallback={<p className="muted chart-placeholder" role="status">Loading chart…</p>}>
              <StatusChart byStatus={byStatus} />
            </Suspense>
          </section>
          <section className="panel breakdown">
            <h2>Completion</h2>
            <p className="muted">Share of issues currently resolved.</p>
            <p className="completion-value">{completion}<span>%</span></p>
            <progress className="completion-progress" value={byStatus.RESOLVED} max={totalIssues} aria-label="Resolved issues" />
            <dl className="breakdown-list">{statuses.map((status) => (
              <div key={status}>
                <dt><span className={`status-dot tone-${status.toLowerCase()}`} />{labels[status]}</dt>
                <dd>{byStatus[status]}</dd>
              </div>
            ))}</dl>
          </section>
        </div>
      ) : (
        <EmptyState icon={ArrowDownRight} title={totalProjects ? 'No issues to report yet' : 'Start with a project'}
          action={<Link className="button" to="/projects">{totalProjects ? 'Open projects' : 'Go to projects'} <ArrowRight aria-hidden="true" /></Link>}>
          {totalProjects ? 'Add an issue to a project to see its progress here.' : 'Create a project to organize your team’s issues and see progress here.'}
        </EmptyState>
      )}
    </>
  );
}

export function MyIssues() {
  const resource = useResource('/users/me/issues');
  return (
    <>
      <Heading eyebrow="Personal queue" title="My Issues" description="Issues assigned to you across your projects." />
      <Resource resource={resource}>{(issues) => issues.length ? (
        <section className="panel assigned-panel">
          <div className="section-heading"><h2>Assigned to you</h2><span className="count">{issues.length}</span></div>
          <ul className="assigned-list">
            {issues.map((issue) => (
              <li key={issue._id}>
                <Link className="assigned-card" to={`/issues/${issue._id}`}>
                  <div className="assigned-title"><strong>{issue.title}</strong><small><Folder aria-hidden="true" /> {issue.projectId.name}</small></div>
                  <div className="card-meta"><Badge value={issue.status} /><Badge value={issue.priority} /></div>
                  <ArrowRight className="row-arrow" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : <EmptyState icon={Inbox} title="You have no assigned issues">Issues assigned to you will appear here.</EmptyState>}</Resource>
    </>
  );
}
