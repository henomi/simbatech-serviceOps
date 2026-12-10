import React, {useState} from 'react';
import {CheckCircle2, Save} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useRouter} from '../../context/RouterContext';
import {useAppData} from '../../context/AppDataContext';
import {Button, Card} from '../../components/ui/Primitives';

export const OrganizationSettingsPage: React.FC = () => {
  const {accessToken, changePassword, setCurrency} = useAuth();
  const {navigate} = useRouter();
  const {orgSettings, updateOrgSettings} = useAppData();

  const [form, setForm] = useState(orgSettings);
  const [saved, setSaved] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    try {
      await updateOrgSettings(form);
      setCurrency(form.defaultCurrency);
      setSaved(true);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Unable to save organization settings.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      navigate('/sign-in?passwordChanged=1', {replace: true});
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Password change failed.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Organization Settings</h1>
        <p className="text-body-md text-on-surface-muted">
          Manage tenant profile, default ETB/USD currency, working hours, dispatch automation, and security rules.
        </p>
      </div>

      {saved ? (
        <div className="p-3.5 rounded-sm bg-success-container text-on-success-container text-body-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Organization settings saved and logged in the security audit trail.
        </div>
      ) : null}

      {settingsError ? (
        <div className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
          {settingsError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">Company Profile & Regional</h2>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Company Legal Name</span>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => setForm({...form, companyName: e.target.value})}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Tax ID (TIN)</span>
              <input
                type="text"
                value={form.taxId}
                onChange={(e) => setForm({...form, taxId: e.target.value})}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface font-mono"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Default Currency</span>
              <select
                value={form.defaultCurrency}
                onChange={(e) => setForm({...form, defaultCurrency: e.target.value as 'ETB' | 'USD'})}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              >
                <option value="ETB">ETB — Ethiopian Birr</option>
                <option value="USD">USD — US Dollar</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Timezone</span>
            <input
              type="text"
              value={form.timezone}
              readOnly
              className="px-3 py-2 rounded-sm bg-surface-subtle border border-outline text-body-md text-on-surface-muted"
            />
          </label>
        </Card>

        <Card className="lg:col-span-6 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">Dispatch, SLA & Security Controls</h2>
          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Shift Start (EAT)</span>
              <input
                type="time"
                value={form.workingHoursStart}
                onChange={(e) => setForm({...form, workingHoursStart: e.target.value})}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Shift End (EAT)</span>
              <input
                type="time"
                value={form.workingHoursEnd}
                onChange={(e) => setForm({...form, workingHoursEnd: e.target.value})}
                className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
              />
            </label>
          </div>

          <label className="flex items-center justify-between p-3 rounded-sm bg-surface border border-outline">
            <span className="text-body-sm text-on-surface">Warn on technician skill mismatch during dispatch</span>
            <input
              type="checkbox"
              checked={form.autoAssignBySkill}
              onChange={(e) => setForm({...form, autoAssignBySkill: e.target.checked})}
              className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-sm bg-surface border border-outline">
            <span className="text-body-sm text-on-surface">Require customer representative sign-off on reports</span>
            <input
              type="checkbox"
              checked={form.requireCustomerSignOff}
              onChange={(e) => setForm({...form, requireCustomerSignOff: e.target.checked})}
              className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-sm bg-surface border border-outline">
            <span className="text-body-sm text-on-surface">Enforce Two-Factor Authentication (MFA) for Admins</span>
            <input
              type="checkbox"
              checked={form.twoFactorRequired}
              onChange={(e) => setForm({...form, twoFactorRequired: e.target.checked})}
              className="w-4 h-4 rounded-xs border-outline-strong text-secondary"
            />
          </label>

          <div className="pt-2 flex justify-end">
            <Button type="submit" variant="primary">
              <Save className="w-4 h-4" />
              Save Configuration
            </Button>
          </div>
        </Card>
      </form>

      <Card className="p-5 flex flex-col gap-4">
        <div>
          <h2 className="font-headline text-headline-sm text-on-surface">Change Password</h2>
          <p className="text-body-sm text-on-surface-muted mt-1">
            Updating your password revokes existing sessions and signs you out.
          </p>
        </div>
        {passwordError ? (
          <div className="p-3 rounded-sm bg-danger-container text-on-danger-container text-body-sm">
            {passwordError}
          </div>
        ) : null}
        {!accessToken ? (
          <p className="text-body-sm text-on-surface-muted">
            Sign in with a backend account to change its password.
          </p>
        ) : null}
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Current Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">New Password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Confirm New Password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="px-3 py-2 rounded-sm bg-surface border border-outline-strong text-body-md text-on-surface"
            />
          </label>
          <div className="md:col-span-3 flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={!accessToken || isChangingPassword}
            >
              {isChangingPassword ? 'Changing password...' : 'Change Password'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default OrganizationSettingsPage;
