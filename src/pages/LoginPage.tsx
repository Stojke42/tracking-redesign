import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Cpu, Eye, EyeOff, Gauge, Lock, Mail, MapPinned, ShieldCheck } from 'lucide-react';
import { Button, Checkbox, Field, Input } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { ROLE_LABELS } from '@/lib/labels';
import { useSession } from '@/store/session';
import { useDb } from '@/store/db';
import { homeRouteFor } from '@/lib/permissions';
import { authenticate, normalizeEmail } from '@/lib/auth';
import { toast } from '@/store/toast';
import { useCurrentUser } from '@/hooks/useScope';

const REMEMBER_KEY = 'stfleet-remember-email';
const MAX_ATTEMPTS = 5;
const LOCK_SECONDS = 30;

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
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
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
                [ShieldCheck, 'Prava pristupa', '6 korisničkih uloga'],
                [Cpu, 'GPS uređaji', 'Tehnički panel'],
              ] as const
            ).map(([Icon, t, d]) => (
              <div key={t} className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur">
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
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Prijava na platformu</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Unesite email adresu i lozinku vašeg naloga.</p>

          <form className="mt-7 space-y-4" onSubmit={submit} noValidate>
            {error && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label={showPassword ? 'Sakrij lozinku' : 'Prikaži lozinku'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <div className="flex items-center justify-between">
              <Checkbox checked={remember} onChange={setRemember} label={<span className="text-[13px]">Zapamti email</span>} />
              <button
                type="button"
                onClick={() => toast.info('Zaboravljena lozinka', 'Za promenu lozinke obratite se administratoru vašeg naloga ili podršci ST Fleet Solutions.')}
                className="text-[13px] font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
              >
                Zaboravili ste lozinku?
              </button>
            </div>
            <Button type="submit" variant="primary" size="lg" className="w-full" iconRight={ArrowRight} loading={loading} disabled={lockLeft > 0}>
              {lockLeft > 0 ? `Pokušajte ponovo za ${lockLeft} s` : 'Prijavi se'}
            </Button>
          </form>
          <p className="mt-6 text-center text-xs text-slate-400">Zaštićena veza · pristup samo za ovlašćene korisnike.</p>
        </div>
      </div>
    </div>
  );
}
