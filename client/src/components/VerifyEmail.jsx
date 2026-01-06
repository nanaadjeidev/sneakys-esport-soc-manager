import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';

const VerifyEmail = () => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [step, setStep] = useState(1); // 1 = enter email, 2 = enter code
  const [universityEmail, setUniversityEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [confirmPersonalEmail, setConfirmPersonalEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [universityName, setUniversityName] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSendCode = async (e) => {
    e.preventDefault();
    setError('');

    // Validate personal email confirmation if personal email is provided
    if (personalEmail && personalEmail !== confirmPersonalEmail) {
      setError('Personal email addresses do not match');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/send-verification-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          universityEmail,
          personalEmail: personalEmail || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to send verification code');
        setIsLoading(false);
        return;
      }

      // Move to step 2
      setUniversityName(data.university);
      setStep(2);
      setIsLoading(false);
    } catch (err) {
      console.error('Error sending verification code:', err);
      setError('An error occurred. Please try again.');
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          code: verificationCode,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to verify code');
        setIsLoading(false);
        return;
      }

      // Refresh user data and redirect to success page
      await refreshUser();
      navigate('/auth/success');
    } catch (err) {
      console.error('Error verifying code:', err);
      setError('An error occurred. Please try again.');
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

            {/* Resend Code */}
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setVerificationCode('');
                setError('');
              }}
              className="w-full text-sm text-gray-300 hover:text-white transition-colors"
              disabled={isLoading}
            >
              Change email or resend code
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <p className="text-xs text-gray-400">
            By verifying your email, you agree to join your university's esports community
          </p>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
