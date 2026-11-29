'use client';

import { type FormEvent, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { supabase } from '../../utils/supabase';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ChangePasswordModal({ isOpen, onClose }: ChangePasswordModalProps) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setPassword('');
    setConfirmation('');
    setShowPassword(false);
    setShowConfirmation(false);
    setErrorMessage(null);
    setSuccessMessage(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (password !== confirmation) {
      setErrorMessage('The passwords do not match.');
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setPassword('');
      setConfirmation('');
      setSuccessMessage('Your password has been changed.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
      <section className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <header className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-[#3D0908]/5 p-2 text-[#3D0908]"><KeyRound className="h-5 w-5" /></span>
            <div>
              <h2 id="change-password-title" className="text-lg font-black text-[#3D0908]">Change password</h2>
              <p className="mt-1 text-xs text-slate-500">Choose a new password for your account.</p>
            </div>
          </div>
          <button type="button" onClick={handleClose} aria-label="Close change password" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-bold text-slate-700">
            New password
            <div className="relative mt-1.5">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-11 text-sm font-normal text-slate-900 outline-none focus:border-[#3D0908] focus:ring-2 focus:ring-[#3D0908]/10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(current => !current)}
                aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-[#3D0908]"
              >
                {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Confirm new password
            <div className="relative mt-1.5">
              <input
                type={showConfirmation ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                value={confirmation}
                onChange={event => setConfirmation(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-11 text-sm font-normal text-slate-900 outline-none focus:border-[#3D0908] focus:ring-2 focus:ring-[#3D0908]/10"
              />
              <button
                type="button"
                onClick={() => setShowConfirmation(current => !current)}
                aria-label={showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-[#3D0908]"
              >
                {showConfirmation ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {errorMessage && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800">{errorMessage}</p>}
          {successMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">{successMessage}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={handleClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
              Close
            </button>
            <button type="submit" disabled={isSaving} className="rounded-lg bg-[#3D0908] px-4 py-2.5 text-xs font-black text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60">
              {isSaving ? 'Saving…' : 'Update password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
