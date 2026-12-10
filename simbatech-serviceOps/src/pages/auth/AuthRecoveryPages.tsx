import React, {useState} from 'react';
import {CheckCircle2, Layers} from 'lucide-react';
import {Link, useRouter} from '../../context/RouterContext';
import {useAuth} from '../../context/AuthContext';
import {Button} from '../../components/ui/Primitives';
import {forgotPassword, resetPassword} from '../../api/auth';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Password recovery request failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface-card border border-outline rounded-md p-6 sm:p-8 shadow-sm flex flex-col gap-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-sm bg-secondary flex items-center justify-center">
            <Layers className="w-4 h-4 text-on-secondary" />
          </div>
          <span className="font-title text-title-md text-on-surface">Simbatech ServiceOps</span>
        </div>
        <div>
          <h1 className="font-headline text-headline-md text-on-surface">Reset Your Password</h1>
          <p className="text-body-sm text-on-surface-muted mt-1">
            Enter your registered work email to receive a password recovery link.
          </p>
        </div>
        {sent ? (
          <div className="p-3.5 rounded-sm bg-success-container text-on-success-container text-body-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              If an account exists for <strong>{email}</strong>, a reset token was generated. In local
              development, check the backend container logs for the token.{' '}
              <Link to="/reset-password" className="underline font-medium">
                Proceed to Reset Password
              </Link>
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error ? (
              <div className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
                {error}
              </div>
            ) : null}
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Work Email *</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@simbatech.et"
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
              />
            </label>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="w-full justify-center"
            >
              {isSubmitting ? 'Requesting token...' : 'Send Reset Link'}
            </Button>
          </form>
        )}
        <div className="pt-3 border-t border-outline flex justify-between text-body-sm">
          <Link to="/sign-in" className="text-secondary hover:underline">
            Back to Sign In
          </Link>
          <Link to="/reset-password" className="text-on-surface-muted hover:text-on-surface">
            Have a token?
          </Link>
        </div>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const {navigate, query} = useRouter();
  const [token, setToken] = useState(() => query.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError('Enter the reset token from the backend logs or recovery link.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await resetPassword(token.trim(), password);
      setDone(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Password reset failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface-card border border-outline rounded-md p-6 sm:p-8 shadow-sm flex flex-col gap-5">
        <div>
          <h1 className="font-headline text-headline-md text-on-surface">Set New Password</h1>
          <p className="text-body-sm text-on-surface-muted mt-1">
            Choose a strong password for your ServiceOps account.
          </p>
        </div>
        {error ? (
          <div className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">{error}</div>
        ) : null}
        {done ? (
          <div className="flex flex-col gap-4">
            <div className="p-3.5 rounded-sm bg-success-container text-on-success-container text-body-sm">
              Password updated successfully. You may now sign in with your new credentials.
            </div>
            <Button type="button" variant="primary" onClick={() => navigate('/sign-in')}>
              Go to Sign In
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Reset Token *</span>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">New Password *</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Confirm Password *</span>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
              />
            </label>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="w-full justify-center"
            >
              {isSubmitting ? 'Updating password...' : 'Update Password'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export const InviteAcceptPage: React.FC = () => {
  const {signInAsRole} = useAuth();
  const {navigate} = useRouter();
  const [fullName, setFullName] = useState('Hanna Tesfaye');
  const [password, setPassword] = useState('');

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface-card border border-outline rounded-md p-6 sm:p-8 shadow-sm flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-mono-sm text-secondary">INVITE · SIMBATECH TRADING PLC</span>
          <span className="px-2 py-0.5 rounded-xs bg-primary-tint text-on-primary-tint text-label-sm">
            Supervisor
          </span>
        </div>
        <div>
          <h1 className="font-headline text-headline-md text-on-surface">Accept Team Invitation</h1>
          <p className="text-body-sm text-on-surface-muted mt-1">
            Abebe Tadesse invited you to join <strong>Simbatech Trading PLC</strong> as Technical Supervisor.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            signInAsRole('supervisor');
            navigate('/service-reports', {replace: true});
          }}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Full Name *</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Set Password *</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface focus:border-secondary focus:outline-none"
            />
          </label>
          <Button type="submit" variant="primary" className="w-full justify-center">
            Activate Account & Continue
          </Button>
        </form>
        <div className="pt-3 border-t border-outline text-body-sm">
          <Link to="/sign-in" className="text-secondary hover:underline">
            Return to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
