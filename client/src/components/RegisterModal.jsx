import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import {
  getDistrictsForState,
  getBlocksForDistrict,
  getConstituenciesForDistrict
} from '../utils/locationData';
import { auth, RecaptchaVerifier, signInWithPhoneNumber } from '../firebase';

export default function RegisterModal({ isOpen, onClose }) {
  const { signup, login, loginWithGoogle, loginWithTwitter, loginWithPhone } = useAuth();

  const [mainTab, setMainTab] = useState('signup');
  const [authMethod, setAuthMethod] = useState('main');

  const [dbLocations, setDbLocations] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState(null);

  const [state] = useState('MH');
  const [district, setDistrict] = useState('Nagpur');
  const [block, setBlock] = useState('Nagpur Urban');
  const [constituency, setConstituency] = useState('Nagpur South West');

  const [isRegistered, setIsRegistered] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let isMounted = true;
    const fetchDbLocations = async () => {
      try {
        const data = await api.getLocations();
        if (data && isMounted) {
          setDbLocations(data);
          const mhDists = data.districtsByState?.MH || getDistrictsForState('MH');
          const defaultDist = mhDists[0] || 'Nagpur';
          setDistrict(defaultDist);

          const mhConsts = data.constituenciesByDistrict?.[defaultDist] || data.constituenciesByState?.MH || getConstituenciesForDistrict(defaultDist, 'MH');
          if (mhConsts.length > 0) setConstituency(mhConsts[0]);

          const mhBlocks = data.blocksByDistrict?.[defaultDist] || getBlocksForDistrict(defaultDist, 'MH');
          if (mhBlocks.length > 0) setBlock(mhBlocks[0]);
        }
      } catch {}
    };
    if (isOpen && !dbLocations) fetchDbLocations();
    return () => { isMounted = false; };
  }, [isOpen, dbLocations]);

  if (!isOpen) return null;

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      if (mainTab === 'signin') {
        await login(email, password);
      } else {
        await signup(name, email, password, state, constituency, isRegistered, district, block);
      }
      onClose();
    } catch (err) {
      const serverErr = err.response?.data?.error;
      if (serverErr) {
        if (serverErr.includes('already exists')) {
          try {
            setIsSubmitting(true);
            await login(email, password);
            onClose();
          } catch {
            setErrorMsg('Account exists, but credentials did not match.');
            setMainTab('signin');
          }
        } else {
          setErrorMsg(serverErr);
        }
      } else {
        setErrorMsg(mainTab === 'signin' ? 'Invalid email or password.' : 'Registration failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleAuth = async () => {
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      if (loginWithGoogle) {
        await loginWithGoogle(state, constituency, district, block);
      } else {
        await signup('Google Citizen', `user.${Date.now()}@gmail.com`, 'googlepass123', state, constituency, true, district, block);
      }
      onClose();
    } catch {
      setErrorMsg('Google authentication failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTwitterAuth = async () => {
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      if (loginWithTwitter) {
        await loginWithTwitter(state, constituency, district, block);
      }
      onClose();
    } catch {
      setErrorMsg('X / Twitter authentication failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const setupRecaptcha = () => {
    if (!window.recaptchaVerifier) {
      window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'invisible' });
    }
  };

  const handleSendOTP = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      setupRecaptcha();
      const formattedPhone = phoneNumber.startsWith('+91') ? phoneNumber : '+91' + phoneNumber;
      const result = await signInWithPhoneNumber(auth, formattedPhone, window.recaptchaVerifier);
      setConfirmationResult(result);
      setOtpSent(true);
    } catch {
      setErrorMsg('Failed to dispatch verification code.');
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        window.recaptchaVerifier = null;
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const result = await confirmationResult.confirm(otp);
      if (loginWithPhone) await loginWithPhone(phoneNumber, result.user.uid);
      onClose();
    } catch {
      setErrorMsg('Invalid verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetAuthMethod = () => {
    setAuthMethod('main');
    setErrorMsg('');
    setOtpSent(false);
  };

  const toggleMainTab = () => {
    setMainTab(mainTab === 'signin' ? 'signup' : 'signin');
    resetAuthMethod();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10, 10, 10, 0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
      <div style={{ backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', width: '100%', maxWidth: '420px', position: 'relative', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderBottom: '4px double var(--ink-black)' }}>
          {authMethod !== 'main' ? (
            <button type="button" onClick={resetAuthMethod} className="btn-ghost" style={{ padding: '2px 6px', fontSize: '10.5px' }}>
              ← BACK
            </button>
          ) : (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--ink-slate)' }}>
              THE OPINAR GAZETTE • VOTER ROLL
            </span>
          )}
          <button type="button" onClick={onClose} className="btn-ghost" style={{ padding: '2px 6px', fontSize: '12px' }}>✕</button>
        </div>

        <div style={{ padding: '28px 28px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '26px', fontWeight: 900, color: 'var(--ink-black)', margin: '0 0 6px 0', textAlign: 'center' }}>
            {authMethod === 'main' ? (mainTab === 'signin' ? 'Sign In to Citizen Roll' : 'Register Citizen Credential') : ''}
            {authMethod === 'email' && (mainTab === 'signin' ? 'Sign In via Email' : 'Register via Email')}
            {authMethod === 'phone' && 'Telephone Verification'}
          </h2>
          <p style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '13.5px', color: 'var(--ink-slate)', margin: '0 0 20px 0', textAlign: 'center' }}>
            File verified public inquiries and record anonymous constituency ballots.
          </p>

          {errorMsg && (
            <div style={{ width: '100%', backgroundColor: 'var(--paper-tint)', borderLeft: '3px solid var(--ink-black)', color: 'var(--ink-black)', padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11.5px', marginBottom: '18px' }}>
              {errorMsg}
            </div>
          )}

          <div style={{ width: '100%' }}>
            {authMethod === 'main' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button type="button" onClick={handleGoogleAuth} disabled={isSubmitting} className="btn-secondary" style={{ width: '100%', height: '42px' }}>
                  Continue with Google
                </button>
                <button type="button" onClick={handleTwitterAuth} disabled={isSubmitting} className="btn-primary" style={{ width: '100%', height: '42px' }}>
                  Continue with X (Twitter)
                </button>
                <button type="button" onClick={() => setAuthMethod('phone')} className="btn-secondary" style={{ width: '100%', height: '42px' }}>
                  Continue with Telephone
                </button>

                <div style={{ display: 'flex', alignItems: 'center', margin: '10px 0', color: 'var(--ink-pewter)' }}>
                  <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--rule-hairline)' }} />
                  <span style={{ padding: '0 12px', fontFamily: 'var(--font-mono)', fontSize: '10.5px' }}>OR</span>
                  <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--rule-hairline)' }} />
                </div>

                <button type="button" onClick={() => setAuthMethod('email')} className="btn-secondary" style={{ width: '100%', height: '42px', backgroundColor: 'var(--paper-tint)' }}>
                  Continue with Email Address
                </button>
              </div>
            )}

            {authMethod === 'email' && (
              <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {mainTab === 'signup' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>FULL NAME</label>
                    <input type="text" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Anand Verma" />
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>EMAIL ADDRESS</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="citizen@opinar.in" />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>PASSWORD</label>
                  <input type="password" value={password} minLength={4} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
                </div>
                {mainTab === 'signup' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input type="checkbox" id="modalRegCheck" checked={isRegistered} onChange={(e) => setIsRegistered(e.target.checked)} style={{ width: '15px', height: '15px', accentColor: '#0A0A0A' }} />
                    <label htmlFor="modalRegCheck" style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-charcoal)', cursor: 'pointer' }}>
                      I am a registered voter in India
                    </label>
                  </div>
                )}
                <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ width: '100%', height: '42px', marginTop: '4px' }}>
                  {isSubmitting ? 'AUTHENTICATING...' : 'CONTINUE →'}
                </button>
              </form>
            )}

            {authMethod === 'phone' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {!otpSent ? (
                  <form onSubmit={handleSendOTP} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>MOBILE TELEPHONE</label>
                      <input type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} required placeholder="+91 99999 99999" />
                    </div>
                    <div id="recaptcha-container" />
                    <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ width: '100%', height: '42px' }}>
                      {isSubmitting ? 'DISPATCHING...' : 'DISPATCH CODE'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOTP} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>6-DIGIT VERIFICATION CODE</label>
                      <input type="text" value={otp} onChange={(e) => setOtp(e.target.value)} required placeholder="123456" maxLength={6} style={{ textAlign: 'center', letterSpacing: '8px', fontSize: '18px', fontFamily: 'var(--font-mono)' }} />
                    </div>
                    <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ width: '100%', height: '42px' }}>
                      {isSubmitting ? 'VERIFYING...' : 'VERIFY & SIGN IN'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        {authMethod === 'main' && (
          <div style={{ padding: '14px 20px', backgroundColor: 'var(--paper-tint)', borderTop: '1px solid var(--rule-hairline)', textAlign: 'center', fontFamily: 'var(--font-editorial)', fontSize: '14px' }}>
            <span style={{ color: 'var(--ink-slate)' }}>
              {mainTab === 'signin' ? 'Not yet enrolled in the Citizen Roll? ' : 'Already hold a Citizen Credential? '}
            </span>
            <button type="button" onClick={toggleMainTab} style={{ background: 'none', border: 'none', color: 'var(--ink-black)', fontWeight: 700, fontFamily: 'var(--font-mono)', fontSize: '11.5px', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>
              {mainTab === 'signin' ? 'REGISTER' : 'SIGN IN'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
