import { Link, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ChevronRight, Folder, LayoutDashboard, ListTodo, LogOut, PanelTop } from 'lucide-react';
import { AuthPage, AuthProvider, SessionGate, useAuth } from './auth';
import { Avatar, Brand, EmptyState, Notice } from './components';
import { useAction } from './hooks';
import { Dashboard, MyIssues } from './overview';
import { Projects, ProjectBoard } from './projects';
import { IssueDetails } from './issues';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: Folder },
  { to: '/my-issues', label: 'My Issues', icon: ListTodo },
];

function Layout() {
  const { user, signOut } = useAuth();
  const logout = useAction();
  const { pathname } = useLocation();
  const section = pathname.startsWith('/issues/') ? 'Projects' : navItems.find(
    ({ to }) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`)),
  )?.label;

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <Link className="brand" to="/" aria-label="DevTrack home"><Brand /></Link>
        <nav aria-label="Main navigation">
          <p className="eyebrow nav-label">Workspace</p>
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} end={to === '/'} to={to}
              className={({ isActive }) => isActive || (to === '/projects' && pathname.startsWith('/issues/')) ? 'active' : undefined}>
              <Icon aria-hidden="true" /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <Avatar name={user.name} size="large" />
          <div className="account-copy"><strong>{user.name}</strong><small title={user.email}>{user.email}</small></div>
          <button className="button icon-button" type="button" disabled={logout.pending} aria-label="Sign out"
            title="Sign out" onClick={() => logout.run(signOut)}><LogOut aria-hidden="true" /></button>
          <Notice error={logout.error} />
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span className="topbar-path"><PanelTop aria-hidden="true" /> Workspace
            {section && <><ChevronRight aria-hidden="true" /> <strong>{section}</strong></>}
          </span>
          <span className="topbar-meta">Issue tracking</span>
        </header>
        <main className="main" id="main-content" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<SessionGate guest />}>
          <Route path="/login" element={<AuthPage key="login" />} />
          <Route path="/register" element={<AuthPage key="register" register />} />
        </Route>
        <Route element={<SessionGate />}>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectBoard />} />
            <Route path="/issues/:id" element={<IssueDetails />} />
            <Route path="/my-issues" element={<MyIssues />} />
            <Route path="*" element={<EmptyState icon={PanelTop} title="Page not found"
              action={<Link className="button primary" to="/">Back to dashboard</Link>}>
              The page may have moved or no longer exists.
            </EmptyState>} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
