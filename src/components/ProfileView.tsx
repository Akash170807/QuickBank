import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ShieldCheck, Save, KeyRound, Monitor, Pencil, X, Camera, Upload, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { BankAccount, LoginHistoryEntry, UserProfile } from '../types/banking';
import { formatCurrency, formatDateTime } from '../utils/format';
import { processProfileImageFile } from '../utils/image';
import { AccountStatusLabel } from './StatusIndicator';

interface ProfileViewProps {
  user: UserProfile;
  account: BankAccount | null;
  startInEditMode?: boolean;
  onProfileUpdated: (user: UserProfile, account: BankAccount | null) => void;
}

const AVATAR_PRESETS = [
  { label: 'Initials Only', value: '' },
  { label: 'Customer Portrait', value: '/src/assets/images/avatar_customer_profile_1797522461207.jpg' },
  { label: 'Executive Portrait', value: '/src/assets/images/avatar_admin_profile_1797522464148.jpg' },
];

const DAILY_LIMIT_PRESETS = [10000, 25000, 50000];

export function ProfileView({
  user,
  account,
  startInEditMode = false,
  onProfileUpdated,
}: ProfileViewProps) {
  const [isEditing, setIsEditing] = useState(startInEditMode);
  const [fullName, setFullName] = useState(user.full_name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone || '');
  const [address, setAddress] = useState(user.address || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url || '');
  const [dailyLimit, setDailyLimit] = useState(
    account ? String(account.daily_limit) : '25000'
  );
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const [photoBusy, setPhotoBusy] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passSaving, setPassSaving] = useState(false);
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');

  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFullName(user.full_name);
    setEmail(user.email);
    setPhone(user.phone || '');
    setAddress(user.address || '');
    setAvatarUrl(user.avatar_url || '');
    setAvatarLoadError(false);
  }, [user]);

  useEffect(() => {
    if (account) {
      setDailyLimit(String(account.daily_limit));
    }
  }, [account]);

  useEffect(() => {
    if (startInEditMode) {
      setIsEditing(true);
    }
  }, [startInEditMode]);

  useEffect(() => {
    api
      .getLoginHistory()
      .then((res) => setLoginHistory(res.history))
      .catch(() => {});
  }, []);

  const resetDraft = () => {
    setFullName(user.full_name);
    setEmail(user.email);
    setPhone(user.phone || '');
    setAddress(user.address || '');
    setAvatarUrl(user.avatar_url || '');
    setAvatarLoadError(false);
    if (account) {
      setDailyLimit(String(account.daily_limit));
    }
    setProfileErr('');
  };

  const handleStartEdit = () => {
    resetDraft();
    setProfileMsg('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    resetDraft();
    setIsEditing(false);
  };

  const handleAvatarFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProfileErr('');
    setProfileMsg('');
    setPhotoBusy(true);
    try {
      const encoded = await processProfileImageFile(file);
      setAvatarLoadError(false);
      setAvatarUrl(encoded);

      if (!isEditing) {
        const res = await api.updateProfile({
          fullName: user.full_name,
          email: user.email,
          phone: user.phone || '',
          address: user.address || '',
          avatarUrl: encoded,
          ...(user.role === 'CUSTOMER' && account ? { dailyLimit: account.daily_limit } : {}),
        });
        onProfileUpdated(res.user, res.account);
        setProfileMsg('Profile picture updated successfully.');
      }
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to upload profile picture.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleQuickRemovePhoto = async () => {
    setProfileErr('');
    setProfileMsg('');
    setAvatarLoadError(false);
    setAvatarUrl('');
    if (!isEditing) {
      setPhotoBusy(true);
      try {
        const res = await api.updateProfile({
          fullName: user.full_name,
          email: user.email,
          phone: user.phone || '',
          address: user.address || '',
          avatarUrl: '',
          ...(user.role === 'CUSTOMER' && account ? { dailyLimit: account.daily_limit } : {}),
        });
        onProfileUpdated(res.user, res.account);
        setProfileMsg('Profile picture removed.');
      } catch (err) {
        setProfileErr(err instanceof Error ? err.message : 'Unable to remove profile picture.');
      } finally {
        setPhotoBusy(false);
      }
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setProfileSaving(true);
    try {
      const payload: {
        fullName: string;
        email: string;
        phone: string;
        address: string;
        avatarUrl: string;
        dailyLimit?: number;
      } = {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        avatarUrl: avatarUrl.trim(),
      };
      if (user.role === 'CUSTOMER' && account) {
        payload.dailyLimit = Number(dailyLimit);
      }

      const res = await api.updateProfile(payload);
      onProfileUpdated(res.user, res.account);
      setProfileMsg('Profile settings saved successfully.');
      setIsEditing(false);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPassMsg('');
    setPassErr('');
    setPassSaving(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setPassMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPassErr(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setPassSaving(false);
    }
  };

  const previewAvatar = isEditing ? avatarUrl.trim() : user.avatar_url;
  const previewName = isEditing ? fullName.trim() || user.full_name : user.full_name;
  const showImage = Boolean(previewAvatar) && !avatarLoadError;

  return (
    <div className="space-y-8 max-w-5xl">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleAvatarFileSelected}
        className="hidden"
        aria-label="Upload profile picture"
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Profile &amp; Security Settings
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Update your profile picture, personal details, transfer limits in INR (₹), and password.
          </p>
        </div>

        {!isEditing && (
          <button
            type="button"
            onClick={handleStartEdit}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Profile</span>
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Profile Details / Edit Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={photoBusy}
                className="relative group shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-cyan-500"
                title="Change profile picture"
              >
                {showImage ? (
                  <img
                    src={previewAvatar}
                    alt={previewName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-display font-bold text-lg flex items-center justify-center">
                    {previewName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Camera className="w-3 h-3" />
                </span>
              </button>

              <div className="min-w-0">
                <div className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                  {previewName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user.email} · {user.role}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Upload className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                    <span>{photoBusy ? 'Uploading...' : 'Change Photo'}</span>
                  </button>
                  {previewAvatar && (
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={handleQuickRemovePhoto}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isEditing ? (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartEdit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>

          {profileMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200">
              {profileMsg}
            </div>
          )}
          {profileErr && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
              {profileErr}
            </div>
          )}

          {!isEditing ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Full Name</span>
                <span className="font-medium text-slate-900 dark:text-white text-right">
                  {user.full_name}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Email Address</span>
                <span className="font-medium text-slate-900 dark:text-white text-right">
                  {user.email}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Phone Number</span>
                <span className="font-medium text-slate-900 dark:text-white text-right">
                  {user.phone || 'Not provided'}
                </span>
              </div>
              <div className="py-3 flex items-start justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  Residential Address
                </span>
                <span className="font-medium text-slate-900 dark:text-white text-right">
                  {user.address || 'Not provided'}
                </span>
              </div>
              {user.role === 'CUSTOMER' && account && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Daily Transfer Limit
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(account.daily_limit, account.currency)}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City, State, PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Profile Picture
                </label>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{photoBusy ? 'Processing...' : 'Upload Photo'}</span>
                  </button>
                  {AVATAR_PRESETS.map((preset) => {
                    const selected = avatarUrl.trim() === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setAvatarLoadError(false);
                          setAvatarUrl(preset.value);
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                          selected
                            ? 'border-cyan-600 bg-cyan-50 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                  onChange={(e) => {
                    setAvatarLoadError(false);
                    setAvatarUrl(e.target.value);
                  }}
                  placeholder={
                    avatarUrl.startsWith('data:')
                      ? 'Uploaded image ready — click Save Changes to keep it'
                      : 'Or paste an HTTPS image URL'
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </div>

              {user.role === 'CUSTOMER' && account && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Daily Transfer Limit (INR ₹1,000 – ₹50,000)
                    </label>
                    <div className="flex items-center gap-1.5">
                      {DAILY_LIMIT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDailyLimit(String(preset))}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
                            Number(dailyLimit) === preset
                              ? 'border-cyan-600 bg-cyan-50 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          ₹{preset.toLocaleString('en-IN')}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-500">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={1000}
                      max={50000}
                      step={500}
                      required
                      value={dailyLimit}
                      onChange={(e) => setDailyLimit(e.target.value)}
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={profileSaving || photoBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Save className="w-4 h-4" />
                  <span>{profileSaving ? 'Saving...' : 'Save Changes'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={profileSaving}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Account Specs & Password */}
        <div className="lg:col-span-5 space-y-6">
          {account && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span>Account Specification</span>
                </h3>
                <AccountStatusLabel status={account.status} />
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Account Number</span>
                <span className="font-mono font-semibold">{account.account_number}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Account Type</span>
                <span className="font-semibold">{account.account_type}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Currency</span>
                <span className="font-mono font-semibold">INR (₹)</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-500">Daily Transfer Limit</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrency(account.daily_limit, account.currency)}
                </span>
              </div>
            </div>
          )}

          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>Change Password</span>
            </h3>

            {passMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200">
                {passMsg}
              </div>
            )}
            {passErr && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
                {passErr}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                New Password (8+ chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={passSaving}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {passSaving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      {/* Login History Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Monitor className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Recent Login Activity
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">IP Address</th>
                <th className="py-3 px-4 font-semibold">Client Device</th>
                <th className="py-3 px-6 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loginHistory.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatDateTime(item.created_at)}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                    {item.ip_address}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-md truncate">
                    {item.device_info}
                  </td>
                  <td className="py-3 px-6 text-right font-semibold">
                    <span
                      className={
                        item.status === 'SUCCESS'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
