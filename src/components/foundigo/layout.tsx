import { Link, useHydrated, useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ScanSearch,
  Moon,
  Sun,
  Plus,
  House,
  Compass,
  Files,
  Sparkles,
  Heart,
  LogIn,
  LogOut,
} from "lucide-react";
import {
  authSessionOptions,
  clearFoundigoQueriesOnAuthChange,
  foundigoService,
} from "@/lib/foundigo";

const navigation = [
  { to: "/", name: "Home", icon: House },
  { to: "/explore", name: "Explore", icon: Compass },
  { to: "/reports", name: "My reports", icon: Files },
  { to: "/matches", name: "My matches", icon: Sparkles },
] as const;

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="FOUNDIGO home">
      <span className="brand-icon" aria-hidden="true">
        <ScanSearch size={23} strokeWidth={2.5} />
        <span />
      </span>
      <span>
        foundigo<span className="brand-dot">.</span>
      </span>
    </Link>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const hydrated = useHydrated();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: authState } = useQuery({
    ...authSessionOptions,
    enabled: hydrated,
  });

  async function handleSignIn() {
    setAuthBusy(true);
    setAuthError("");
    try {
      await foundigoService.signInWithGoogle();
      await clearFoundigoQueriesOnAuthChange(queryClient);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Google Sign-In failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    setAuthError("");
    try {
      await foundigoService.signOut();
      await clearFoundigoQueriesOnAuthChange(queryClient);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-out failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem("foundigo-theme");
      const value = saved !== "light";
      setDark(value);
      document.documentElement.classList.toggle("dark", value);
    } catch {
      document.documentElement.classList.add("dark");
    }
  }, []);

  function toggleTheme() {
    const value = !dark;
    setDark(value);
    document.documentElement.classList.toggle("dark", value);
    try {
      localStorage.setItem("foundigo-theme", value ? "dark" : "light");
    } catch {
      /* Theme storage is optional when browser storage is blocked. */
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <header className="site-header">
        <div className="header-inner">
          <Brand />
          <nav className="desktop-nav" aria-label="Main navigation">
            {navigation.slice(0, 2).map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: true }}
                activeProps={{ className: "nav-active" }}
              >
                {n.name}
              </Link>
            ))}
            <Link to="/report" activeProps={{ className: "nav-active" }}>
              Report
            </Link>
            {navigation.slice(2).map((n) => (
              <Link key={n.to} to={n.to} activeProps={{ className: "nav-active" }}>
                {n.name}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <button
              className="theme-button"
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              title={dark ? "Switch to light theme" : "Switch to dark theme"}
              onClick={toggleTheme}
              disabled={!hydrated}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={dark ? "sun" : "moon"}
                  initial={{ opacity: 0, rotate: -45, scale: 0.7 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 45, scale: 0.7 }}
                  transition={{ duration: 0.18 }}
                >
                  {dark ? <Sun size={18} /> : <Moon size={18} />}
                </motion.span>
              </AnimatePresence>
            </button>
            {authState?.authenticated ? (
              <div className="header-auth-group">
                <span className="header-user-chip" title={authState.user?.email ?? undefined}>
                  {authState.user?.displayName || authState.user?.email || "Signed in"}
                </span>
                <button
                  type="button"
                  className="button outlined auth-button"
                  aria-label="Sign out"
                  disabled={!hydrated || authBusy}
                  onClick={handleSignOut}
                >
                  <LogOut size={15} />
                  {authBusy ? "Signing out…" : "Sign out"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="button outlined auth-button"
                aria-label="Sign in with Google"
                title="Sign in with Google"
                disabled={!hydrated || authBusy}
                onClick={handleSignIn}
              >
                <LogIn size={15} />
                {authBusy ? "Signing in…" : "Sign in"}
              </button>
            )}
            <Link to="/report" className="button primary header-report">
              <Plus size={17} /> Report an item
            </Link>
          </div>
        </div>
      </header>
      {authError ? (
        <div className="auth-banner-error" role="alert">
          <span>{authError}</span>
          <button type="button" onClick={() => setAuthError("")} aria-label="Dismiss auth error">
            Dismiss
          </button>
        </div>
      ) : null}
      <motion.main
        id="main-content"
        key={location.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.main>
      <footer className="site-footer">
        <div className="footer-top">
          <div>
            <Brand />
            <p>Lost things. Found people.</p>
          </div>
          <div className="footer-links">
            <Link to="/explore">Explore items</Link>
            <Link to="/report">Report an item</Link>
            <Link to="/privacy">
              Safety & privacy <ArrowUpRight size={14} />
            </Link>
          </div>
          <span className="footer-note">
            Campus kindness looks good on you.
            <Heart size={16} />
          </span>
        </div>
        <div className="footer-bottom">
          <span>© 2026 FOUNDIGO. Made for your campus.</span>
          <span>LESS LOST. MORE FOUND.</span>
        </div>
      </footer>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.slice(0, 2).map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: true }}
            activeProps={{ className: "nav-active" }}
          >
            <n.icon size={20} />
            {n.name}
          </Link>
        ))}
        <Link to="/report" className="mobile-report" activeProps={{ className: "nav-active" }}>
          <span>
            <Plus size={23} />
          </span>
          Report
        </Link>
        {navigation.slice(2).map((n) => (
          <Link key={n.to} to={n.to} activeProps={{ className: "nav-active" }}>
            <n.icon size={20} />
            {n.to === "/reports" ? "Reports" : "Matches"}
          </Link>
        ))}
      </nav>
    </MotionConfig>
  );
}
