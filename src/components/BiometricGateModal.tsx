import React, { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, ShieldCheck, X, Lock } from 'lucide-react';
import {
  enrollWebAuthnBiometric,
  hashPasskeyPin,
  isPlatformBiometricSupported,
  verifyPasskeyPin,
  verifyWebAuthnBiometric,
} from '../lib/biometrics';
import type { UserAccount } from '../types/campaign';

interface Props {
  isOpen: boolean;
  mode: 'enroll' | 'verify';
  actionLabel: string;
  userAccount: UserAccount;
  username: string;
  onSuccess: (updatedCredential?: {
    biometricType: 'webauthn' | 'passkey_pin';
    biometricCredentialId: string;
  }) => void;
  onCancel?: () => void;
  canDismiss?: boolean;
}

export const BiometricGateModal: React.FC<Props> = ({
  isOpen,
  mode,
  actionLabel,
  userAccount,
  username,
  onSuccess,
  onCancel,
  canDismiss = true,
}) => {
  const [webAuthnReady, setWebAuthnReady] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [authTab, setAuthTab] = useState<'hardware' | 'pin'>('hardware');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setPinInput('');
    setConfirmPinInput('');
    isPlatformBiometricSupported().then((supported) => {
      setWebAuthnReady(supported);
      if (
        mode === 'verify' &&
        userAccount.biometricType === 'passkey_pin'
      ) {
        setAuthTab('pin');
      } else if (supported) {
        setAuthTab('hardware');
      } else {
        setAuthTab('pin');
      }
    });
  }, [isOpen, mode, userAccount.biometricType]);

  if (!isOpen) return null;

  const handleHardwareAction = async () => {
    setBusy(true);
    setError('');
    try {
      if (mode === 'enroll') {
        const { credentialId } = await enrollWebAuthnBiometric(
          userAccount.uid,
          userAccount.displayName,
          username
        );
        onSuccess({
          biometricType: 'webauthn',
          biometricCredentialId: credentialId,
        });
      } else {
        if (!userAccount.biometricCredentialId) {
          throw new Error('No hardware biometric credential enrolled yet.');
        }
        const ok = await verifyWebAuthnBiometric(userAccount.biometricCredentialId);
        if (!ok) throw new Error('Biometric verification failed.');
        onSuccess();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} You may use Security Passkey PIN if this browser environment restricts platform biometrics.`
          : 'Biometric prompt failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (pinInput.length < 6) {
      setError('Passkey PIN must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'enroll') {
        if (pinInput !== confirmPinInput) {
          setError('Passkey PIN confirmation does not match.');
          setBusy(false);
          return;
        }
        const hash = await hashPasskeyPin(pinInput, userAccount.uid);
        onSuccess({
          biometricType: 'passkey_pin',
          biometricCredentialId: hash,
        });
      } else {
        if (!userAccount.biometricCredentialId) {
          setError('No passkey enrolled. Please enroll biometrics first.');
          setBusy(false);
          return;
        }
        const valid = await verifyPasskeyPin(
          pinInput,
          userAccount.uid,
          userAccount.biometricCredentialId
        );
        if (!valid) {
          setError('Invalid security passkey PIN.');
          setBusy(false);
          return;
        }
        onSuccess();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification error.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#03190c]/85 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl border border-emerald-200 shadow-2xl overflow-hidden">
        <div className="bg-[#052E16] text-emerald-50 px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-800/80 border border-emerald-600/50 flex items-center justify-center text-amber-300">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">
                {mode === 'enroll' ? 'Biometric Security Enrollment' : 'Biometric Verification Required'}
              </h2>
              <p className="text-xs text-emerald-200/80">{actionLabel}</p>
            </div>
          </div>
          {canDismiss && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close biometric dialog"
              className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800/70 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-5">
          {/* Method Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setAuthTab('hardware')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                authTab === 'hardware'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Fingerprint className="w-4 h-4" />
              Device Biometrics
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('pin')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                authTab === 'pin'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              Cryptographic Passkey
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {authTab === 'hardware' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>WebAuthn FIDO2 Platform Authenticator</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {webAuthnReady
                    ? 'Your device supports Touch ID, Face ID, Windows Hello, or Android Biometrics.'
                    : 'Platform authenticator sensor not detected in this viewport; you can still attempt WebAuthn or switch to Cryptographic Passkey.'}
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleHardwareAction}
                className="w-full py-3 px-4 rounded-lg bg-emerald-800 text-white font-semibold text-sm hover:bg-emerald-900 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Fingerprint className="w-4 h-4" />
                {busy
                  ? 'Waiting for Biometric Sensor...'
                  : mode === 'enroll'
                  ? 'Register Biometric Passkey'
                  : 'Verify with Biometrics'}
              </button>
            </div>
          ) : (
            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                Protected by PBKDF2-SHA256 (100,000 iterations).{' '}
                {mode === 'enroll'
                  ? 'Set a 6+ character campaign passkey for step-up biometric verification.'
                  : 'Enter your enrolled campaign passkey to authorize this action.'}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {mode === 'enroll' ? 'Create Security Passkey (min 6 chars)' : 'Enter Security Passkey'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="••••••"
                    required
                    minLength={6}
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {mode === 'enroll' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm Security Passkey
                  </label>
                  <input
                    type="password"
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    placeholder="••••••"
                    required
                    minLength={6}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-4 rounded-lg bg-emerald-800 text-white font-semibold text-sm hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {busy
                  ? 'Deriving Cryptographic Proof...'
                  : mode === 'enroll'
                  ? 'Save Passkey Credential'
                  : 'Verify & Unlock'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
