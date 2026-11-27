/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { auth } from './lib/firebase.ts';
import { LandingPage } from './pages/LandingPage.tsx';
import { RoleLoginPage } from './pages/RoleLoginPage.tsx';
import { WorkspaceShell } from './pages/WorkspaceShell.tsx';
import { apiClient } from './services/apiClient.ts';
import { AuthSession, UserRole } from './types/hisaab.ts';

type ScreenView = 'landing' | 'login' | 'workspace';
const REMEMBERED_SESSION_KEY = 'hisaab_remembered_session_v1';

export default function App() {
  const [screen, setScreen] = useState<ScreenView>('landing');
  const [preselectedRole, setPreselectedRole] = useState<UserRole | undefined>(
    undefined
  );
  const [session, setSession] = useState<AuthSession | null>(null);
  const [_firebaseAuthReady, setFirebaseAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => {
      setFirebaseAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    try {
      const raw = localStorage.getItem(REMEMBERED_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as AuthSession;
      if (!saved?.token) {
        localStorage.removeItem(REMEMBERED_SESSION_KEY);
        return;
      }
      apiClient.setToken(saved.token);
      fetch('/api/auth/session', {
        headers: { Authorization: `Bearer ${saved.token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((verifiedSession) => {
          if (!active) return;
          if (verifiedSession && verifiedSession.role) {
            setSession({ ...verifiedSession, token: saved.token });
            setScreen('workspace');
          } else {
            apiClient.setToken(null);
            localStorage.removeItem(REMEMBERED_SESSION_KEY);
          }
        })
        .catch(() => {
          if (!active) return;
          apiClient.setToken(null);
        });
    } catch {
      localStorage.removeItem(REMEMBERED_SESSION_KEY);
    }
    return () => {
      active = false;
    };
  }, []);

  const handleNavigateLogin = (role?: UserRole) => {
    setPreselectedRole(role);
    setScreen('login');
  };

  const handleAuthenticated = (newSession: AuthSession, rememberMe = false) => {
    apiClient.setToken(newSession.token);
    if (rememberMe) {
      try {
        localStorage.setItem(REMEMBERED_SESSION_KEY, JSON.stringify(newSession));
      } catch {
        // Ignore storage errors
      }
    } else {
      try {
        localStorage.removeItem(REMEMBERED_SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    setSession(newSession);
    setScreen('workspace');
  };

  const handleLogout = async () => {
    apiClient.setToken(null);
    try {
      localStorage.removeItem(REMEMBERED_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    if (session?.authMode === 'firebase_google') {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut failures if auth was already cleared
      }
    }
    setSession(null);
    setScreen('landing');
  };

  const handleSwitchRole = () => {
    setScreen('login');
  };

  return (
    <ErrorBoundary>
      {screen === 'landing' && (
        <LandingPage onNavigateLogin={handleNavigateLogin} />
      )}
      {screen === 'login' && (
        <RoleLoginPage
          initialRole={preselectedRole}
          onBackLanding={() => setScreen(session ? 'workspace' : 'landing')}
          onAuthenticated={handleAuthenticated}
        />
      )}
      {screen === 'workspace' && session && (
        <WorkspaceShell
          session={session}
          onLogout={handleLogout}
          onSwitchRole={handleSwitchRole}
        />
      )}
    </ErrorBoundary>
  );
}
