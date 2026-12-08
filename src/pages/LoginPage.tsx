import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Cpu, Eye, EyeOff, Gauge, Lock, Mail, MapPinned, ShieldCheck } from 'lucide-react';
import { Button, Checkbox, Field, Input, Modal } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { ROLE_LABELS } from '@/lib/labels';
import { useSession } from '@/store/session';
import { useDb } from '@/store/db';
import { homeRouteFor } from '@/lib/permissions';
import { authenticate, normalizeEmail } from '@/lib/auth';
import { DEMO_USERS } from '@/lib/seed';
import { toast } from '@/store/toast';
import { useCurrentUser } from '@/hooks/useScope';

const REMEMBER_KEY = 'stfleet-remember-email';
const MAX_ATTEMPTS = 5;
const LOCK_SECONDS = 30;
// Failed attempts and the lock survive a page reload, so the "attempts left" warning is truthful.
const ATTEMPTS_KEY = 'stfleet-login-attempts';
const readAttempts = (): { n: number; lockedUntil: number } => {
  try {
    const v = JSON.parse(sessionStorage.getItem(ATTEMPTS_KEY) ?? 'null');
    return v && typeof v.n === 'number' ? v : { n: 0, lockedUntil: 0 };
  } catch {
    return { n: 0, lockedUntil: 0 };
  }
};
const writeAttempts = (n: number, lockedUntil: number) => {
  try {
    if (!n && !lockedUntil) sessionStorage.removeItem(ATTEMPTS_KEY);
    else sessionStorage.setItem(ATTEMPTS_KEY, JSON.stringify({ n, lockedUntil }));
  } catch {
    /* storage unavailable */
  }
};

const readRemembered = () => {
  try {
    const v = localStorage.getItem(REMEMBER_KEY);
    return v ? normalizeEmail(v) : '';
  } catch {
    return '';
  }
};

export function LoginPage() {
  const current = useCurrentUser();
  const login = useSession((s) => s.login);
  const nav = useNavigate();
  const [email, setEmail] = useState(readRemembered);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(() => !!readRemembered());
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempts, setAttemptsState] = useState(() => readAttempts().n);
  const [lockedUntil, setLockedUntilState] = useState(() => readAttempts().lockedUntil);
  const [forgotOpen, setForgotOpen] = useState(false);
  const setAttempts = (n: number) => {
    setAttemptsState(n);
    writeAttempts(n, lockedUntil);
  };
  const setLockedUntil = (t: number) => {
    setLockedUntilState(t);
    writeAttempts(0, t);
  };
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (lockedUntil <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [lockedUntil]);

  if (current) return <Navigate to={homeRouteFor(current.role)} replace />;

  const lockLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const emailError = !email.trim() ? 'Unesite email adresu' : !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Neispravan format email adrese' : null;
  const passwordError = !password ? 'Unesite lozinku' : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setError(null);
    if (emailError || passwordError || lockLeft > 0) return;
    setLoading(true);
    setTimeout(() => {
      const res = authenticate(email, password, useDb.getState().db);
      setLoading(false);
      if (!res.ok) {
        const n = attempts + 1;
        setAttempts(n);
        setPassword('');
        setTouched(false);
        if (n >= MAX_ATTEMPTS) {
          setLockedUntil(Date.now() + LOCK_SECONDS * 1000);
          setNow(Date.now());
          setAttempts(0);
          setError(`Previše neuspešnih pokušaja. Prijava je privremeno blokirana ${LOCK_SECONDS} sekundi.`);
        } else setError(`${res.message} Preostalo pokušaja: ${MAX_ATTEMPTS - n}.`);
        return;
      }
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, res.user.email);
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* storage unavailable */
      }
      writeAttempts(0, 0);
      login(res.user.id);
      toast.success(`Dobrodošli, ${res.user.name.split(' ')[0]}`, `Prijavljeni ste kao ${ROLE_LABELS[res.user.role]}.`);
      nav(homeRouteFor(res.user.role));
    }, 500);
  };

  return (
    <div className="flex min-h-full flex-col bg-white dark:bg-slate-950 lg:flex-row">
      <div className="relative hidden overflow-hidden bg-navy-900 lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:p-12">
        <svg className="absolute inset-0 h-full w-full opacity-[0.18]" aria-hidden>
          <defs>
            <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M48 0H0V48" fill="none" stroke="#7f9fd6" strokeWidth=".6" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
          <path d="M60 620 C 200 520, 260 420, 380 380 S 560 240, 700 160" stroke="#2b7fff" strokeWidth="3" fill="none" strokeDasharray="10 8" />
          <path d="M20 300 C 160 340, 300 300, 420 460 S 640 560, 760 520" stroke="#60a5fa" strokeWidth="2" fill="none" />
          {[[380, 380], [700, 160], [420, 460], [60, 620]].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="14" fill="#2b7fff" opacity=".25" />
              <circle cx={x} cy={y} r="5" fill="#fff" />
            </g>
          ))}
        </svg>
        <div className="relative">
          <Logo onDark height={40} />
          <div className="mt-2 text-xs uppercase tracking-[0.2em] text-navy-200">GPS Fleet Management</div>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-white">Kompletna kontrola vaše flote – u realnom vremenu.</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-navy-200">
            Praćenje vozila, istorija kretanja, potrošnja goriva, specijalne lokacije, održavanje i automatski izveštaji na jednom mestu.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            {(
              [
                [MapPinned, 'Praćenje uživo', 'GPS pozicije u realnom vremenu'],
                [Gauge, 'Telemetrija', 'Brzina, RPM, gorivo'],
                [ShieldCheck, 'Prava pristupa', 'Modularne korisničke uloge'],
                [Cpu, 'GPS uređaji', 'Tehnički panel'],
              ] as const
            ).map(([Icon, t, d]) => (
              <div key={t} className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
                <Icon size={18} className="text-brand-400" />
                <div className="mt-2 text-sm font-semibold text-white">{t}</div>
                <div className="text-xs text-navy-200">{d}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-xs text-navy-300">© {new Date().getFullYear()} ST Fleet Solutions · Sva prava zadržana</div>
      </div>

      <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo height={32} />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-primary">Prijava na platformu</h2>
          <p className="mt-1 text-sm text-tertiary">Unesite email adresu i lozinku vašeg naloga.</p>

          <form className="mt-7 space-y-4" onSubmit={submit} noValidate>
            {error && (
              <div role="alert" className="flex items-start gap-3 rounded-xl bg-error-primary p-4 text-sm font-medium text-error-primary ring-1 ring-error_subtle ring-inset">
                <AlertCircle size={20} className="shrink-0 text-fg-error-secondary" aria-hidden />
                <span>{error}</span>
              </div>
            )}
            <Field label="Email adresa" error={touched ? emailError : null}>
              <Input
                type="email"
                icon={Mail}
                autoComplete="username"
                autoFocus={!email}
                placeholder="ime.prezime@firma.rs"
                value={email}
                invalid={touched && !!emailError}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11"
              />
            </Field>
            <Field label="Lozinka" error={touched ? passwordError : null}>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  icon={Lock}
                  autoComplete="current-password"
                  autoFocus={!!email}
                  placeholder="••••••••"
                  value={password}
                  invalid={touched && !!passwordError}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-fg-quaternary outline-brand hover:text-fg-quaternary_hover focus-visible:outline-2"
                  aria-label={showPassword ? 'Sakrij lozinku' : 'Prikaži lozinku'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <div className="flex items-center justify-between">
              <Checkbox checked={remember} onChange={setRemember} label={<span className="text-sm">Zapamti email</span>} />
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="rounded-sm text-sm font-semibold text-brand-secondary outline-brand hover:text-brand-secondary_hover focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Zaboravili ste lozinku?
              </button>
            </div>
            <Button type="submit" variant="primary" size="lg" className="w-full" iconRight={ArrowRight} loading={loading} disabled={lockLeft > 0}>
              {lockLeft > 0 ? `Pokušajte ponovo za ${lockLeft} s` : 'Prijavi se'}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-tertiary">Zaštićena veza · pristup samo za ovlašćene korisnike.</p>
        </div>
      </div>
      <ForgotPasswordModal open={forgotOpen} onClose={() => setForgotOpen(false)} initialEmail={email} />
    </div>
  );
}

/**
 * Password reset request. There is no mail backend, so the request is delivered in-app to the account's
 * administrator (notification center). The reply is the same whether or not the account exists.
 */
function ForgotPasswordModal({ open, onClose, initialEmail }: { open: boolean; onClose: () => void; initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setEmail(initialEmail);
      setSent(false);
      setTouched(false);
    }
  }, [open, initialEmail]);
  const err = !email.trim() ? 'Unesite email adresu' : !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Neispravan format email adrese' : null;
  const send = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (err) return;
    const user = DEMO_USERS.find((u) => u.email.toLowerCase() === normalizeEmail(email));
    if (user) {
      useDb.getState().addNotifications([
        {
          customerId: user.customerIds?.[0] ?? 'c1',
          timestamp: new Date().toISOString(),
          type: 'system',
          category: 'password_reset',
          ruleId: null,
          vehicleId: null,
          severity: 'medium',
          title: 'Zahtev za novu lozinku',
          message: `${user.name} (${user.email}) traži promenu lozinke. Lozinku možete postaviti u modulu Korisnička prava.`,
          channel: 'app',
          recipients: [],
          status: 'delivered',
          read: false,
        },
      ]);
    }
    setSent(true);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Lock}
      size="sm"
      title={sent ? 'Zahtev je poslat' : 'Zaboravljena lozinka'}
      subtitle={sent ? undefined : 'Administrator vašeg naloga dobiće zahtev za promenu lozinke.'}
      footer={
        sent ? (
          <Button variant="primary" onClick={onClose}>
            Nazad na prijavu
          </Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Otkaži
            </Button>
            <Button variant="primary" type="submit" form="forgot-form">
              Pošalji zahtev
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <p className="text-sm text-tertiary">
          Ako nalog sa adresom <span className="font-medium text-secondary">{email.trim()}</span> postoji, administrator je obavešten i javiće vam se sa novom lozinkom.
        </p>
      ) : (
        <form id="forgot-form" onSubmit={send} noValidate>
          <Field label="Email adresa" error={touched ? err : null}>
            <Input type="email" icon={Mail} autoComplete="username" autoFocus placeholder="ime.prezime@firma.rs" value={email} invalid={touched && !!err} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </form>
      )}
    </Modal>
  );
}
