import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Folder, FolderPlus, LayoutGrid, Pencil, Plus, Search, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import { api, labels, priorities, statuses } from './api';
import { useAuth } from './auth';
import { Avatar, DeleteDialog, Dialog, EmptyState, Heading, Notice, Resource } from './components';
import { useAction, useResource } from './hooks';
import { IssueCard, IssueForm } from './issues';

function ProjectForm({ project, onClose, onSaved }) {
  const action = useAction();
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    action.run(async () => {
      const response = project ? await api.patch(`/projects/${project._id}`, values) : await api.post('/projects', values);
      onSaved(response.data);
    });
  }
  return (
    <Dialog title={project ? 'Edit project' : 'New project'} pending={action.pending} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <fieldset disabled={action.pending}>
          <label>Project name<input name="name" defaultValue={project?.name} required maxLength={100} /></label>
          <label>Description<textarea name="description" defaultValue={project?.description} maxLength={2000} rows={4} /></label>
          <Notice error={action.error} />
          <div className="actions"><button className="button primary" type="submit">
            {project ? 'Save project' : 'Create project'}
          </button></div>
        </fieldset>
      </form>
    </Dialog>
  );
}

export function Projects() {
  const data = useResource('/projects');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <Heading eyebrow="Workspace" title="Projects" description="Open a board to track issues and collaborate with your team.">
        <button className="button primary" onClick={() => setCreating(true)}><Plus aria-hidden="true" /> New project</button>
      </Heading>
      <Resource resource={data}>{(projects) => projects.length ? (
        <div className="project-grid">{projects.map((project) => (
          <Link className="panel project-card" to={`/projects/${project._id}`} key={project._id}>
            <div className="project-card-top">
              <span className="project-icon"><Folder aria-hidden="true" /></span>
              <span className={`role-chip${project.owner === user._id ? ' role-owner' : ''}`}>{project.owner === user._id ? 'Owner' : 'Member'}</span>
            </div>
            <h2>{project.name}</h2>
            <p className="muted project-description">{project.description || 'No description'}</p>
            <div className="project-card-footer">
              <span><Users aria-hidden="true" /> {project.members.length} {project.members.length === 1 ? 'member' : 'members'}</span>
              <span>Open board <ArrowUpRight aria-hidden="true" /></span>
            </div>
          </Link>
        ))}</div>
      ) : (
        <EmptyState icon={FolderPlus} title="No projects yet">Create a project to organize issues and add teammates.</EmptyState>
      )}</Resource>
      {creating && <ProjectForm onClose={() => setCreating(false)} onSaved={(project) => navigate(`/projects/${project._id}`)} />}
    </>
  );
}

function Members({ project, owner, onClose, onUpdated }) {
  const [members, setMembers] = useState(project.members);
  const [message, setMessage] = useState('');
  const action = useAction();
  function addMember(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setMessage('');
    action.run(async () => {
      const { data } = await api.post(`/projects/${project._id}/members`, fields);
      setMembers(data.members);
      setMessage('Membership saved.');
      form.reset();
    });
  }
  function close() {
    onClose();
    if (members !== project.members) onUpdated();
  }
  return (
    <Dialog title="Project members" pending={action.pending} onClose={close}>
      <ul className="member-list">{members.map((member) => (
        <li key={member._id}>
          <div className="member-identity"><Avatar name={member.name} size="large" />
            <span><strong>{member.name}</strong><small>{member.email}</small></span>
          </div>
          <span className={`role-chip${member._id === project.owner ? ' role-owner' : ''}`}>
            {member._id === project.owner ? 'Owner' : 'Member'}
          </span>
        </li>
      ))}</ul>
      {owner && <form className="form" onSubmit={addMember}>
        <fieldset disabled={action.pending}>
          <label>Member email<input type="email" name="email" required maxLength={254} /></label>
          <Notice error={action.error} />
          {message && <p className="muted" role="status">{message}</p>}
          <div className="actions"><button type="submit" className="button primary">Add member</button></div>
        </fieldset>
      </form>}
    </Dialog>
  );
}

const filterKeys = ['q', 'status', 'priority', 'assignee'];

function BoardFilters({ members, params, onChange, onClear }) {
  const query = params.get('q') ?? '';
  return (
    <div className="filters">
      <form className="search-filter" key={query} onSubmit={(event) => {
        event.preventDefault();
        onChange('q', new FormData(event.currentTarget).get('q').trim());
      }}>
        <label>Search issues<span className="search-input"><Search aria-hidden="true" /><input type="search" name="q"
          defaultValue={query} maxLength={100} placeholder="Title or description" /></span></label>
        <button type="submit" className="button">Search</button>
      </form>
      <label>Status<select value={params.get('status') ?? ''} onChange={(event) => onChange('status', event.target.value)}>
        <option value="">All statuses</option>
        {statuses.map((status) => <option key={status} value={status}>{labels[status]}</option>)}
      </select></label>
      <label>Priority<select value={params.get('priority') ?? ''} onChange={(event) => onChange('priority', event.target.value)}>
        <option value="">All priorities</option>
        {priorities.map((priority) => <option key={priority} value={priority}>{labels[priority]}</option>)}
      </select></label>
      <label>Assignee<select value={params.get('assignee') ?? ''} onChange={(event) => onChange('assignee', event.target.value)}>
        <option value="">All assignees</option>
        <option value="unassigned">Unassigned</option>
        {members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
      </select></label>
      <button className="button" disabled={!params.size} onClick={onClear}>Clear filters</button>
    </div>
  );
}

function Board({ project, refresh }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState(null);
  const filters = new URLSearchParams(filterKeys.filter((key) => params.get(key)).map((key) => [key, params.get(key)]));
  const resource = useResource(`/projects/${project._id}/issues?${filters}`);
  const owner = project.owner === user._id;
  const close = () => setDialog(null);

  function changeFilter(key, value) {
    // History can already contain a filter that React hasn't rendered yet.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  return (
    <>
      <Link className="breadcrumb" to="/projects"><ArrowLeft aria-hidden="true" /> Projects</Link>
      <Heading eyebrow="Project" title={project.name} description={project.description}>
        <div className="actions">
          <button className="button" onClick={() => setDialog('members')}><Users aria-hidden="true" /> Members</button>
          {owner && <button className="button" onClick={() => setDialog('edit')}><Pencil aria-hidden="true" /> Edit project</button>}
          {owner && <button className="button danger-outline" onClick={() => setDialog('delete')}><Trash2 aria-hidden="true" /> Delete project</button>}
          <button className="button primary" onClick={() => setDialog('issue')}><Plus aria-hidden="true" /> New issue</button>
        </div>
      </Heading>
      <div className="board-toolbar">
        <div className="board-toolbar-heading"><LayoutGrid aria-hidden="true" /><h2>Issue board</h2></div>
        <section className="filter-section" aria-label="Board filters">
          <div className="eyebrow filter-label"><SlidersHorizontal aria-hidden="true" /> Filters</div>
          <BoardFilters members={project.members} params={params} onChange={changeFilter} onClear={() => setParams({})} />
        </section>
      </div>
      <Resource resource={resource}>{(issues) => <>
        <p className="board-summary" role="status">{issues.length} {issues.length === 1 ? 'issue' : 'issues'}{filters.size ? ' matching filters' : ' on this board'}</p>
        <div className="board">
          {statuses.map((status) => {
            const cards = issues.filter((issue) => issue.status === status);
            return (
              <section className={`column column-${status.toLowerCase()}`} key={status} aria-label={labels[status]}>
                <h2><span className={`status-dot tone-${status.toLowerCase()}`} />{labels[status]} <span className="count">{cards.length}</span></h2>
                {cards.length ? cards.map((issue) => <IssueCard key={issue._id} issue={issue} />) : <p className="muted empty-column">No issues</p>}
              </section>
            );
          })}
        </div>
      </>}</Resource>
      {dialog === 'members' && <Members project={project} owner={owner} onClose={close} onUpdated={refresh} />}
      {dialog === 'edit' && <ProjectForm project={project} onClose={close} onSaved={() => { close(); refresh(); }} />}
      {dialog === 'issue' && <IssueForm project={project} onClose={close} onSaved={() => { close(); resource.refresh(); }} />}
      {dialog === 'delete' && <DeleteDialog title="Delete project" message={`Permanently delete “${project.name}” and all of its issues?`}
        onClose={close} onDelete={async () => {
          await api.delete(`/projects/${project._id}`);
          navigate('/projects', { replace: true });
        }} />}
    </>
  );
}

export function ProjectBoard() {
  const { id } = useParams();
  const resource = useResource(`/projects/${id}`);
  return <Resource resource={resource}>{(project) => <Board key={id} project={project} refresh={resource.refresh} />}</Resource>;
}
