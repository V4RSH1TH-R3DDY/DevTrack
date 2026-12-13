import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Pencil, Trash2 } from 'lucide-react';
import { api, labels, priorities, statusActions, types } from './api';
import { useAuth } from './auth';
import { Avatar, Badge, DeleteDialog, Dialog, Heading, Notice, Resource } from './components';
import { useAction, useResource } from './hooks';

export function IssueForm({ issue, project, onClose, onSaved }) {
  const action = useAction();
  const title = issue ? 'Edit issue' : 'New issue';
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    fields.assignee = fields.assignee || null;
    action.run(async () => {
      if (issue) await api.patch(`/issues/${issue._id}`, fields);
      else await api.post(`/projects/${project._id}/issues`, fields);
      onSaved();
    });
  }
  return (
    <Dialog title={title} onClose={onClose} pending={action.pending}>
      <form className="form" onSubmit={submit}>
        <fieldset disabled={action.pending}>
          <label>Title<input name="title" defaultValue={issue?.title} required maxLength={140} /></label>
          <label>Description<textarea name="description" defaultValue={issue?.description} maxLength={10000} rows={5} /></label>
          <div className="field-row">
            <label>Type<select name="type" defaultValue={issue?.type ?? 'BUG'}>
              {types.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
            </select></label>
            <label>Priority<select name="priority" defaultValue={issue?.priority ?? 'MEDIUM'}>
              {priorities.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
            </select></label>
          </div>
          <label>Assignee<select name="assignee" defaultValue={issue?.assignee?._id ?? ''}>
            <option value="">Unassigned</option>
            {project.members.map(({ _id, name, email }) => <option key={_id} value={_id}>{name} ({email})</option>)}
          </select></label>
          <Notice error={action.error} />
          <div className="actions"><button className="button primary" type="submit">{issue ? 'Save issue' : 'Create issue'}</button></div>
        </fieldset>
      </form>
    </Dialog>
  );
}

export function IssueCard({ issue }) {
  return (
    <Link className="issue-card" to={`/issues/${issue._id}`}>
      <div className="card-meta"><Badge value={issue.type} /><Badge value={issue.priority} /></div>
      <strong>{issue.title}</strong>
      <div className="issue-card-footer">
        <small><Avatar name={issue.assignee?.name} />{issue.assignee?.name ?? 'Unassigned'}</small>
        <ArrowUpRight aria-hidden="true" />
      </div>
    </Link>
  );
}

function IssueView({ issue, project, refresh }) {
  const { user } = useAuth();
  const [dialog, setDialog] = useState(null);
  const statusUpdate = useAction();
  const navigate = useNavigate();
  const next = statusActions[issue.status];
  const canDelete = project.owner === user._id || issue.reportedBy?._id === user._id;
  const close = () => setDialog(null);
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

  return (
    <>
      <Link className="breadcrumb" to={`/projects/${project._id}`}><ArrowLeft aria-hidden="true" /> {project.name}</Link>
      <Heading eyebrow="Issue details" title={issue.title}>
        <div className="actions">
          <button className="button" onClick={() => setDialog('edit')} disabled={statusUpdate.pending}><Pencil aria-hidden="true" /> Edit issue</button>
          {canDelete && <button className="button danger-outline" onClick={() => setDialog('delete')}
            disabled={statusUpdate.pending}><Trash2 aria-hidden="true" /> Delete issue</button>}
        </div>
      </Heading>
      <div className="detail-grid">
        <section className="panel">
          <h2>Description</h2>
          <p className="prose-text">{issue.description || 'No description added.'}</p>
          <div className="issue-dates">
            <CalendarDays aria-hidden="true" />
            <span>Created <time dateTime={issue.createdAt}>{dateFormat.format(new Date(issue.createdAt))}</time></span>
            <span>Updated <time dateTime={issue.updatedAt}>{dateFormat.format(new Date(issue.updatedAt))}</time></span>
          </div>
        </section>
        <section className="panel">
          <h2>Properties</h2>
          <dl className="details">
            <div><dt>Status</dt><dd><Badge value={issue.status} /></dd></div>
            <div><dt>Type</dt><dd><Badge value={issue.type} /></dd></div>
            <div><dt>Priority</dt><dd><Badge value={issue.priority} /></dd></div>
            <div><dt>Assignee</dt><dd><Avatar name={issue.assignee?.name} />{issue.assignee?.name ?? 'Unassigned'}</dd></div>
            <div><dt>Reported by</dt><dd><Avatar name={issue.reportedBy?.name} />{issue.reportedBy?.name ?? 'Unknown'}</dd></div>
          </dl>
          <Notice error={statusUpdate.error} retry={statusUpdate.error ? refresh : undefined} />
          <button className="button primary" disabled={statusUpdate.pending} onClick={() => statusUpdate.run(async () => {
            await api.patch(`/issues/${issue._id}`, { status: next.status });
            refresh();
          })}>{next.label} <ArrowRight aria-hidden="true" /></button>
        </section>
      </div>
      {dialog === 'edit' && <IssueForm issue={issue} project={project} onClose={close} onSaved={() => { close(); refresh(); }} />}
      {dialog === 'delete' && <DeleteDialog title="Delete issue" message={`Permanently delete “${issue.title}”?`}
        onClose={close} onDelete={async () => {
          await api.delete(`/issues/${issue._id}`);
          navigate(`/projects/${project._id}`, { replace: true });
        }} />}
    </>
  );
}

export function IssueDetails() {
  const { id } = useParams();
  const issue = useResource(`/issues/${id}`);
  const project = useResource(issue.data ? `/projects/${issue.data.projectId}` : null);
  return (
    <Resource resource={issue}>{(data) => (
      <Resource resource={project}>{(details) => (
        <IssueView key={id} issue={data} project={details} refresh={issue.refresh} />
      )}</Resource>
    )}</Resource>
  );
}
