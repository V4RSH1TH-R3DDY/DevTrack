import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ArrowRight, GitPullRequest, Layers3, ListChecks } from 'lucide-react';
import { api, errorMessage } from './api';
import { useAction } from './hooks';
import { Badge, Brand, Notice } from './components';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const intercept = api.interceptors.response.use(undefined, (error) => {
      if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/')) {
        setSession({ user: null });
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(intercept);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/auth/me', { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setSession({ user: data });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) setSession({ user: null });
        else setSession({ error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [attempt]);

  async function signIn(mode, values) {
    const { data } = await api.post(`/auth/${mode}`, values);
    setSession({ user: data });
  }
  async function signOut() {
    await api.post('/auth/logout');
    setSession({ user: null });
  }
  function retry() {
    setSession({ loading: true });
    setAttempt((value) => value + 1);
  }

  return <AuthContext.Provider value={{ ...session, signIn, signOut, retry }}>{children}</AuthContext.Provider>;
}

export function SessionGate({ guest = false }) {
  const { loading, user, error, retry } = useAuth();
  const location = useLocation();
  if (loading) return <div className="center"><p role="status">Checking your session…</p></div>;
  if (error) return <div className="center"><Notice error={error} retry={retry} /></div>;
  if (guest && user) return <Navigate to={location.state?.from ?? '/'} replace />;
  if (!guest && !user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <Outlet />;
}

export function AuthPage({ register = false }) {
  const { signIn } = useAuth();
  const location = useLocation();
  const action = useAction();

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const mode = register ? 'register' : 'login';
    action.run(() => signIn(mode, values));
  }

  return (
    <main className="auth-screen">
      <section className="auth-entry">
        <div className="brand"><Brand /></div>
        <div className="auth-card">
          <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
          <p className="page-description">
            {register ? 'Start tracking issues with your team.' : 'Sign in to access your projects and assigned issues.'}
          </p>
          <form className="form" onSubmit={submit}>
            <fieldset disabled={action.pending} aria-busy={action.pending}>
              {register && <label>Name<input name="name" placeholder="Your name" required maxLength={80} autoComplete="name" /></label>}
              <label>Email<input name="email" type="email" placeholder="you@example.com" required maxLength={254} autoComplete="email" /></label>
              <label>Password<input name="password" type="password" placeholder={register ? 'At least 8 characters' : undefined}
                required minLength={register ? 8 : undefined} maxLength={72}
                autoComplete={register ? 'new-password' : 'current-password'} /></label>
              <Notice error={action.error} />
              <button className="button primary" type="submit">
                {action.pending ? 'Please wait…' : register ? 'Register' : 'Sign in'} <ArrowRight aria-hidden="true" />
              </button>
            </fieldset>
          </form>
          <p className="auth-switch">
            {register ? 'Already registered? ' : 'New to DevTrack? '}
            <Link className="text-link" to={register ? '/login' : '/register'} state={location.state}>
              {register ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </div>
      </section>
      <aside className="auth-preview" aria-label="DevTrack workspace preview">
        <div className="preview-inner">
          <p className="eyebrow preview-kicker"><Layers3 aria-hidden="true" /> Built for software teams</p>
          <h2>Track issues.<br /><span>Ship better software.</span></h2>
          <p>See what’s open, who owns it, and what’s ready to ship.</p>
          <div className="preview-board" aria-hidden="true">
            <div className="preview-board-heading"><ListChecks /> Example issue board <GitPullRequest /></div>
            <div><span className="status-dot tone-open" /> <strong>Fix login redirect</strong><Badge value="HIGH" /></div>
            <div><span className="status-dot tone-in_progress" /> <strong>Review onboarding flow</strong><Badge value="IN_PROGRESS" /></div>
            <div><span className="status-dot tone-resolved" /> <strong>Update error messages</strong><Badge value="RESOLVED" /></div>
          </div>
        </div>
      </aside>
    </main>
  );
}
