import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';
import {
  getOpenUniversities,
  sendVerificationCode as authSendVerificationCode,
  verifyCode as authVerifyCode,
  joinOpenUniversity,
  getUniversitiesList,
  submitAlumniApplication,
  UniversityNotFoundError,
  RateLimitError,
  type OpenUniversity,
  type UniversityListItem,
} from '../services/authService';

const VerifyEmail: React.FC = () => {
  const navigate = useNavigate();
  const { refreshUser, isAuthenticated, login } = useAuth();
  const [step, setStep] = useState<1 | 2>(1); // 1 = enter email, 2 = enter code
  const [universityEmail, setUniversityEmail] = useState<string>('');
  const [personalEmail, setPersonalEmail] = useState<string>('');
  const [confirmPersonalEmail, setConfirmPersonalEmail] = useState<string>('');
  const [verificationCode, setVerificationCode] = useState<string>('');
  const [universityName, setUniversityName] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [showUniversityNotFoundModal, setShowUniversityNotFoundModal] = useState<boolean>(false);
  const [universityDomain, setUniversityDomain] = useState<string>('');

  // Open enrollment / tester mode
  const [openUniversities, setOpenUniversities] = useState<OpenUniversity[]>([]);
  const [isTester, setIsTester] = useState<boolean>(false);
  const [testerEmail, setTesterEmail] = useState<string>('');
  const [testerError, setTesterError] = useState<string>('');

  // Alumni application mode
  const [showAlumniFlow, setShowAlumniFlow] = useState<boolean>(false);
  const [allUniversities, setAllUniversities] = useState<UniversityListItem[]>([]);
  const [alumniUniId, setAlumniUniId] = useState<number | null>(null);
  const [alumniMessage, setAlumniMessage] = useState<string>('');
  const [alumniError, setAlumniError] = useState<string>('');
  const [alumniSuccess, setAlumniSuccess] = useState<string>('');
  const [alumniLoading, setAlumniLoading] = useState<boolean>(false);

  useEffect(() => {
    getOpenUniversities()
      .then(data => setOpenUniversities((data?.universities) || []))
      .catch(() => {});
    getUniversitiesList()
      .then(data => setAllUniversities(data?.universities || []))
      .catch(() => {});
  }, []);

  const handleAlumniApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlumniError('');
    if (!alumniUniId) {
      setAlumniError('Please select your university');
      return;
    }
    setAlumniLoading(true);
    try {
      const result = await submitAlumniApplication(alumniUniId, alumniMessage || undefined);
      setAlumniSuccess(`Your alumni application to ${result.university} has been submitted. The committee will review it shortly.`);
    } catch (err) {
      setAlumniError(err instanceof Error ? err.message : 'Failed to submit application');
    } finally {
      setAlumniLoading(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent | null, isResend = false) => {
    if (e) e.preventDefault();
    setError('');

    // Validate personal email confirmation if personal email is provided
    if (personalEmail && personalEmail !== confirmPersonalEmail) {
      setError('Personal email addresses do not match');
      return;
    }

    setIsLoading(true);

    try {
      const data = await authSendVerificationCode(universityEmail, personalEmail || null);

      // Move to step 2 or show success message for resend
      setUniversityName(data.university || '');
      if (!isResend) {
        setStep(2);
      } else {
        // Show success message briefly
        setSuccessMessage('New code sent! Check your email.');
        setTimeout(() => setSuccessMessage(''), 3000);
      }
      setResendCooldown(60); // Start 60 second cooldown
      setIsLoading(false);
    } catch (err: unknown) {
      if (err instanceof UniversityNotFoundError) {
        // Extract domain from the error or from the email
        const domain = universityEmail.split('@')[1] || universityEmail;
        setUniversityDomain(domain);
        setShowUniversityNotFoundModal(true);
        setIsLoading(false);
        return;
      }
      if (err instanceof RateLimitError) {
        setResendCooldown(err.retryAfter);
        setError(err.message);
        setIsLoading(false);
        return;
      }
      setError(err instanceof Error ? err.message : 'An error occurred. Please try again.');
      setIsLoading(false);
    }
  };

  // Cooldown timer effect
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => {
        setResendCooldown(resendCooldown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await authVerifyCode(verificationCode);
      // Refresh user data and redirect to success page
      await refreshUser();
      navigate('/auth/success');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred. Please try again.');
      setIsLoading(false);
    }
  };

  const handleJoinAsTester = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesterError('');
    if (!testerEmail) {
      setTesterError('Please enter your email');
      return;
    }
    const uni = openUniversities[0]; // use the first open-enrollment university
    setIsLoading(true);
    try {
      await joinOpenUniversity(uni.uni_id, testerEmail);
      await refreshUser();
      navigate('/auth/success');
    } catch (err: unknown) {
      setTesterError(err instanceof Error ? err.message : 'An error occurred. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-purple-900 to-pink-900 px-4">
      <div className="bg-white/10 backdrop-blur-md rounded-lg p-8 max-w-md w-full">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-white mb-2">
            {step === 1 ? 'Verify Your Email' : 'Enter Verification Code'}
          </h1>
          <p className="text-gray-300">
            {step === 1
              ? 'Enter your university email to join your university\'s esports community'
              : `We sent a verification code to ${universityEmail}`}
          </p>
          {step === 2 && (
            <p className="text-yellow-300/80 text-xs mt-2">
              Can't find it? Check your junk or spam folder.
            </p>
          )}
        </div>

        {step === 1 ? (
          <form onSubmit={handleSendCode} className="space-y-4">
            {/* University Email */}
            <div>
              <label
                htmlFor="universityEmail"
                className="block text-sm font-medium text-gray-200 mb-2"
              >
                University Email <span className="text-red-400">*</span>
              </label>
              <input
                type="email"
                id="universityEmail"
                required
                value={universityEmail}
                onChange={(e) => setUniversityEmail(e.target.value)}
                placeholder="your.name@university.edu"
                className="w-full px-4 py-2 rounded-lg bg-white/20 border border-white/30 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                disabled={isLoading}
              />
              <p className="mt-1 text-xs text-gray-400">
                Your university will be automatically detected from your email domain
              </p>
            </div>

            {/* Personal Email (Optional) */}
            <div>
              <label
                htmlFor="personalEmail"
                className="block text-sm font-medium text-gray-200 mb-2"
              >
                Personal Email <span className="text-gray-400">(Optional)</span>
              </label>
              <input
                type="email"
                id="personalEmail"
                value={personalEmail}
                onChange={(e) => setPersonalEmail(e.target.value)}
                placeholder="your.personal@email.com"
                className="w-full px-4 py-2 rounded-lg bg-white/20 border border-white/30 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                disabled={isLoading}
              />
              <p className="mt-1 text-xs text-gray-400">
                For account recovery and notifications
              </p>
            </div>

            {/* Confirm Personal Email (shown only if personal email is entered) */}
            {personalEmail && (
              <div>
                <label
                  htmlFor="confirmPersonalEmail"
                  className="block text-sm font-medium text-gray-200 mb-2"
                >
                  Confirm Personal Email <span className="text-red-400">*</span>
                </label>
                <input
                  type="email"
                  id="confirmPersonalEmail"
                  required={!!personalEmail}
                  value={confirmPersonalEmail}
                  onChange={(e) => setConfirmPersonalEmail(e.target.value)}
                  placeholder="your.personal@email.com"
                  className={`w-full px-4 py-2 rounded-lg bg-white/20 border ${
                    confirmPersonalEmail && personalEmail !== confirmPersonalEmail
                      ? 'border-red-500'
                      : 'border-white/30'
                  } text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500`}
                  disabled={isLoading}
                />
                {confirmPersonalEmail && personalEmail !== confirmPersonalEmail && (
                  <p className="mt-1 text-xs text-red-400">
                    Email addresses do not match
                  </p>
                )}
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3">
                <p className="text-red-200 text-sm">{error}</p>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: isLoading
                  ? '#666'
                  : `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              }}
            >
              {isLoading ? 'Sending Code...' : 'Send Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            {/* University Name Display */}
            {universityName && (
              <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-3 text-center">
                <p className="text-green-200 text-sm font-medium">
                  Joining: {universityName}
                </p>
              </div>
            )}

            {/* Verification Code */}
            <div>
              <label
                htmlFor="verificationCode"
                className="block text-sm font-medium text-gray-200 mb-2"
              >
                Verification Code <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                id="verificationCode"
                required
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                className="w-full px-4 py-2 rounded-lg bg-white/20 border border-white/30 text-white text-center text-2xl tracking-widest placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                disabled={isLoading}
              />
              <p className="mt-1 text-xs text-gray-400 text-center">
                Enter the 6-digit code sent to your email (expires in 15 minutes)
              </p>
            </div>

            {/* Success Message */}
            {successMessage && (
              <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-3">
                <p className="text-green-200 text-sm">{successMessage}</p>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3">
                <p className="text-red-200 text-sm">{error}</p>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading || verificationCode.length !== 6}
              className="w-full py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: isLoading || verificationCode.length !== 6
                  ? '#666'
                  : `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              }}
            >
              {isLoading ? 'Verifying...' : 'Verify Code'}
            </button>

            {/* Resend Code Button */}
            <button
              type="button"
              onClick={() => handleSendCode(null, true)}
              disabled={isLoading || resendCooldown > 0}
              className="w-full py-2 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed border border-white/30"
              style={{
                backgroundColor: resendCooldown > 0 || isLoading ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.2)',
              }}
            >
              {resendCooldown > 0
                ? `Resend code in ${resendCooldown}s`
                : isLoading
                ? 'Sending...'
                : 'Resend Code'}
            </button>

            {/* Change Email Button */}
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setVerificationCode('');
                setError('');
                setResendCooldown(0);
              }}
              className="w-full text-sm text-gray-300 hover:text-white transition-colors"
              disabled={isLoading}
            >
              Change email address
            </button>
          </form>
        )}

        <div className="mt-6 text-center space-y-3">
          <p className="text-xs text-gray-400">
            By verifying your email, you agree to join your university's esports community
          </p>
          {step === 1 && (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs text-gray-500 hover:text-gray-300 transition-colors underline underline-offset-2"
            >
              Skip for now. I'll verify my university later in Settings.
            </button>
          )}
        </div>

        {/* Alumni Application Section */}
        {step === 1 && !showAlumniFlow && (
          <div className="mt-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-white/20" />
              <span className="text-xs text-gray-400 uppercase tracking-wider">or</span>
              <div className="flex-1 h-px bg-white/20" />
            </div>
            <div
              className="rounded-xl p-5 border cursor-pointer transition-all hover:border-amber-400/60 hover:bg-amber-500/10"
              style={{ backgroundColor: 'rgba(217, 119, 6, 0.08)', border: '1px solid rgba(217, 119, 6, 0.35)' }}
              role="button"
              tabIndex={0}
              onClick={() => setShowAlumniFlow(true)}
              onKeyDown={e => e.key === 'Enter' && setShowAlumniFlow(true)}
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 14l9-5-9-5-9 5 9 5z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                  </svg>
                </div>
                <div>
                  <p className="text-amber-300 font-semibold text-sm">Are you an alumnus / alumna?</p>
                  <p className="text-amber-200/70 text-xs mt-1">
                    Apply to join your university's esports society as alumni. The committee will review your application.
                  </p>
                  <p className="text-amber-400 text-xs font-medium mt-2 flex items-center gap-1">
                    Apply to join as alumni
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Alumni Application Form */}
        {step === 1 && showAlumniFlow && (
          <div className="mt-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-white/20" />
              <span className="text-xs text-amber-400 uppercase tracking-wider font-medium">Alumni Application</span>
              <div className="flex-1 h-px bg-white/20" />
            </div>

            {alumniSuccess ? (
              <div className="rounded-xl p-5 bg-green-500/10 border border-green-500/30 text-center space-y-3">
                <svg className="w-10 h-10 mx-auto text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-green-300 text-sm">{alumniSuccess}</p>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
                >
                  Continue to Home
                </button>
              </div>
            ) : (
              <form onSubmit={handleAlumniApply} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-200 mb-2">
                    Select Your University <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={alumniUniId ?? ''}
                    onChange={e => setAlumniUniId(e.target.value ? Number(e.target.value) : null)}
                    required
                    className="w-full px-4 py-2.5 rounded-lg bg-white/20 border border-white/30 text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    style={{ fontSize: 16 }}
                    disabled={alumniLoading}
                  >
                    <option value="" className="bg-gray-900 text-white">Choose a university...</option>
                    {allUniversities.map(u => (
                      <option key={u.uni_id} value={u.uni_id} className="bg-gray-900 text-white">
                        {u.uni_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-200 mb-2">
                    Message <span className="text-gray-400">(Optional)</span>
                  </label>
                  <textarea
                    value={alumniMessage}
                    onChange={e => setAlumniMessage(e.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="Tell the committee about yourself: graduation year, games you played, your society involvement..."
                    className="w-full px-4 py-2.5 rounded-lg bg-white/20 border border-white/30 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none text-sm"
                    style={{ fontSize: 16 }}
                    disabled={alumniLoading}
                  />
                </div>

                {alumniError && (
                  <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3">
                    <p className="text-red-200 text-sm">{alumniError}</p>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setShowAlumniFlow(false); setAlumniError(''); }}
                    disabled={alumniLoading}
                    className="flex-1 py-2.5 rounded-lg text-sm font-medium text-white border border-white/30 hover:bg-white/10 transition-colors disabled:opacity-50"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={alumniLoading || !alumniUniId}
                    className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}
                  >
                    {alumniLoading ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Tester / open enrollment section - only shown when there are open-enrollment universities */}
        {openUniversities.length > 0 && step === 1 && (
          <div className="mt-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-white/20" />
              <span className="text-xs text-gray-400 uppercase tracking-wider">or</span>
              <div className="flex-1 h-px bg-white/20" />
            </div>

            {!isAuthenticated ? (
              <div className="rounded-lg p-4 text-center" style={{ backgroundColor: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.3)' }}>
                <p className="text-sm text-gray-300 mb-3">
                  Log in with Discord to join <strong>{openUniversities[0].uni_name}</strong> as a tester.
                </p>
                <button
                  type="button"
                  onClick={login}
                  className="px-5 py-2 rounded-lg font-medium text-white text-sm transition-all duration-300"
                  style={{ background: 'linear-gradient(135deg, #7c3aed, #db2777)' }}
                >
                  Login with Discord
                </button>
              </div>
            ) : (
              <>
                <label className="flex items-center gap-3 cursor-pointer select-none group">
                  <div
                    className="w-9 h-5 rounded-full relative flex-shrink-0 transition-colors duration-200"
                    style={{ backgroundColor: isTester ? '#7c3aed' : '#374151' }}
                    onClick={() => setIsTester(v => !v)}
                  >
                    <div
                      className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200"
                      style={{ transform: isTester ? 'translateX(17px)' : 'translateX(2px)' }}
                    />
                  </div>
                  <span className="text-sm text-gray-200" onClick={() => setIsTester(v => !v)}>
                    I'm a tester, join <strong>{openUniversities[0].uni_name}</strong>
                  </span>
                </label>

                {isTester && (
                  <form onSubmit={handleJoinAsTester} className="mt-3 space-y-3">
                    <input
                      type="email"
                      required
                      value={testerEmail}
                      onChange={e => setTesterEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="w-full px-4 py-2 rounded-lg bg-white/20 border border-white/30 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      style={{ fontSize: 16 }}
                      disabled={isLoading}
                    />
                    {testerError && (
                      <p className="text-red-300 text-xs">{testerError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2.5 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
                      style={{ background: 'linear-gradient(135deg, #7c3aed, #db2777)' }}
                    >
                      {isLoading ? 'Joining...' : 'Join as Tester'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* University Not Found Modal */}
      {showUniversityNotFoundModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-xl p-6 max-w-lg w-full border border-white/10 shadow-2xl">
            {/* Header */}
            <div className="flex items-start gap-4 mb-4">
              <div className="w-12 h-12 rounded-full bg-yellow-500/20 flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-white mb-1">
                  University Not Registered
                </h3>
                <p className="text-sm text-gray-400">
                  Domain: <span className="text-white font-mono">{universityDomain}</span>
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-4 mb-6">
              <p className="text-gray-300">
                Your university is not yet registered on our platform. To get it added, email{' '}
                <span className="font-semibold text-white">admin@esportsunihub.com</span> with the subject{' '}
                <span className="font-mono text-white">New University Request (your university)</span> and include the following:
              </p>

              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-blue-300 mb-2">
                  Required information:
                </h4>
                <ul className="text-sm text-gray-300 space-y-1.5 list-disc list-inside">
                  <li>University official name</li>
                  <li>Society name</li>
                  <li>Email domain - <span className="font-mono text-white">{universityDomain}</span></li>
                  <li>President's Discord username or ID</li>
                  <li>Proof this user is president</li>
                  <li>Society PNG logo</li>
                </ul>
              </div>

              <div className="bg-white/5 rounded-lg p-4 border border-white/10">
                <p className="text-xs text-gray-400 mb-2">Send your request to:</p>
                <a
                  href="mailto:admin@esportsunihub.com"
                  className="text-lg font-semibold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent hover:from-purple-300 hover:to-pink-300 transition-all"
                >
                  admin@esportsunihub.com
                </a>
              </div>
            </div>

            {/* Footer */}
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowUniversityNotFoundModal(false);
                  setUniversityEmail('');
                  setPersonalEmail('');
                  setConfirmPersonalEmail('');
                }}
                className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300"
                style={{
                  background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                }}
              >
                Try Different Email
              </button>
              <a
                href={`mailto:admin@esportsunihub.com?subject=New%20University%20Request%20(${encodeURIComponent(universityDomain)})&body=University%20official%20name:%0D%0ASociety%20name:%0D%0AEmail%20domain:%20${universityDomain}%0D%0APresident's%20Discord%20username%20or%20ID:%0D%0A`}
                className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300 text-center border border-white/20 hover:bg-white/10"
              >
                Send Email
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VerifyEmail;
