import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthUser, me } from '../lib/appApi';

// Google's "G", as Google's sign-in branding gives it
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="w-[18px] h-[18px]" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

// The sign-in page: Postbly is only for signed-in people (each has their own plan, credits and brands).
function SignIn() {
  const error = new URLSearchParams(window.location.search).get('auth_error');
  const next = window.location.pathname + window.location.search.replace(/[?&]auth_error=[^&]*/, '');
  return (
    <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center px-4">
      <div className="w-full max-w-[380px] bg-white rounded-2xl border border-[#E7E2D8] shadow-deck p-8 text-center space-y-6">
        <div className="space-y-3">
          <img src="/postbly-icon.svg" alt="" className="w-11 h-11 mx-auto" />
          <div className="text-[26px] tracking-tight text-[#1C1917] font-semibold">Postbly</div>
          <div className="text-[13.5px] text-[#57534E]">Sign in to make this week's posts for your brand.</div>
        </div>
        <a
          href={`/api/auth/google/start?next=${encodeURIComponent(next || '/app')}`}
          className="w-full h-11 rounded-xl border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] transition-colors flex items-center justify-center gap-3 text-[14px] font-medium text-[#1F1F1F]"
        >
          <GoogleG /> Continue with Google
        </a>
        {error && <div className="text-[12.5px] text-rose-700">{error}</div>}
      </div>
    </div>
  );
}

/** Shows the app to a signed-in user and the sign-in page to anyone else. */
export function SignedIn({ children }: { children: (user: AuthUser) => React.ReactNode }) {
  const [state, setState] = useState<{ user: AuthUser | null } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    me()
      .then((user) => setState({ user }))
      .catch((e) => setError((e as Error).message));
  }, []);
  if (error) return <div className="min-h-screen flex items-center justify-center text-[13px] text-rose-700">{error}</div>;
  if (!state)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#78716C]" />
      </div>
    );
  return state.user ? <>{children(state.user)}</> : <SignIn />;
}
