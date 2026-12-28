import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GSI_SCRIPT_ID = 'google-gsi-client';
const GSI_MAX_WIDTH = 360;

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
      />
    </svg>
  );
}

export default function GoogleSignInButton({
  mode = 'signin',
  onCredential,
  onError,
}) {
  const { theme } = useTheme();
  const wrapperRef = useRef(null);
  const hostRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const initializedRef = useRef(false);

  const handlersRef = useRef({ onCredential, onError });
  useEffect(() => {
    handlersRef.current = { onCredential, onError };
  });

  const renderGoogleButton = useCallback(() => {
    const wrapper = wrapperRef.current;
    const host = hostRef.current;
    if (!GOOGLE_CLIENT_ID || !window.google?.accounts?.id || !wrapper || !host) return;

    const width = Math.round(wrapper.getBoundingClientRect().width);
    if (!width) return;

    if (!initializedRef.current) {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response?.credential) {
            handlersRef.current.onCredential(response.credential);
          } else {
            handlersRef.current.onError?.('Google sign-in did not return a credential.');
          }
        },
      });
      initializedRef.current = true;
    }

    host.innerHTML = '';
    window.google.accounts.id.renderButton(host, {
      type: 'standard',
      theme: theme === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      shape: 'pill',
      text: mode === 'signup' ? 'signup_with' : 'continue_with',
      logo_alignment: 'left',
      width: Math.min(width, GSI_MAX_WIDTH),
    });

    setFailed(false);
    setReady(true);
  }, [theme, mode]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const onLoad = () => renderGoogleButton();
    const onScriptError = () => setFailed(true);

    let script = document.getElementById(GSI_SCRIPT_ID);
    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else if (!script) {
      script = document.createElement('script');
      script.id = GSI_SCRIPT_ID;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.addEventListener('load', onLoad);
      script.addEventListener('error', onScriptError);
      document.head.appendChild(script);
    } else {
      script.addEventListener('load', onLoad);
      script.addEventListener('error', onScriptError);
    }

    const observer = new ResizeObserver(() => renderGoogleButton());
    if (wrapperRef.current) observer.observe(wrapperRef.current);

    return () => {
      observer.disconnect();
      if (script) {
        script.removeEventListener('load', onLoad);
        script.removeEventListener('error', onScriptError);
      }
    };
  }, [renderGoogleButton]);

  // Friendly clickable fallback when VITE_GOOGLE_CLIENT_ID isn't configured yet
  if (!GOOGLE_CLIENT_ID) {
    return (
      <button
        type="button"
        className="btn btn-secondary btn-full google-fallback-btn"
        onClick={() =>
          onError?.(
            'Set VITE_GOOGLE_CLIENT_ID in frontend/.env and GOOGLE_CLIENT_ID for the backend, then restart.'
          )
        }
      >
        <GoogleMark />
        <span>{mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}</span>
      </button>
    );
  }

  return (
    <div ref={wrapperRef} className="google-btn-wrap">
      <div ref={hostRef} className={`google-btn-host ${ready ? '' : 'hidden'}`} />
      {!ready && (
        <div className="btn btn-secondary btn-full google-fallback-btn" aria-hidden="true">
          <GoogleMark />
          <span>{failed ? 'Google Sign-In unavailable' : 'Loading Google...'}</span>
        </div>
      )}
    </div>
  );
}
