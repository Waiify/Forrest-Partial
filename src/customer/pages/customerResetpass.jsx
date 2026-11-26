import { useState } from 'react'
import { Mail, ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import useSettings from '../../hooks/useSettings2'
import { authApiUrl } from '../../services/authApi'
import '../../index.css'
import backgroundImage from '../../assets/page_background.jpg'


function ResetPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState({ loading: false, error: '', success: '' })

  // On/off settings from the admin Settings page
  const settings = useSettings()
  const emailOff = !settings.emailEnabled

  const handleChange = (e) => {
    setEmail(e.target.value)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setStatus({ loading: true, error: '', success: '' })

    try {
      const res = await fetch(authApiUrl('forgot-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Could not send the code.')

      navigate('/api/auth/verify-reset-code', { state: { email } })
    } catch (err) {
      setStatus({ loading: false, error: err.message, success: '' })
    }
  }

  const inputClass =
    "w-full border border-gray-300 rounded-lg pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-800"

  return (
    <div
      className="flex min-h-dvh w-full items-center justify-center p-3 sm:p-6"
      style={{
        backgroundImage: `url(${backgroundImage})`,
        backgroundSize: "cover",
        backgroundAttachment: "fixed",
        backgroundPosition: "center"
      }}
    >
      <div className="absolute inset-0 bg-black/10 pointer-events-none"></div>


      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-green-950 bg-white/95 p-5 shadow-xl sm:p-8 md:p-10">

        <h2 className="text-2xl font-bold text-green-800 mb-1 mt-2">Reset your password</h2>
        <p className="text-sm text-gray-500 mt-2 mb-6">
         Enter the email linked to your account and we'll send you a verification code to reset your password.
        </p>

        {!status.success ? (
          <form onSubmit={handleSubmit} className="signup-form flex flex-col gap-3">

            {/* Shown right away when the admin has turned email off */}
            {emailOff && (
              <p
                className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-3"
                role="alert"
              >
                Password reset by email is currently unavailable. Please contact the administrator.
              </p>
            )}

            <div className="flex flex-col gap-1 mb-0.9">
              <label htmlFor="email" className="text-xs font-semibold text-green-800">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="email"
                  id="email"
                  name="email"
                  placeholder="youremail@gmail.com"
                  value={email}
                  onChange={handleChange}
                  required
                  disabled={emailOff}
                  className={`${inputClass} disabled:bg-gray-100`}
                />
              </div>
            </div>

            {status.error && (
              <p className="signup-error text-xs text-red-600">{status.error}</p>
            )}

            <button
              type="submit"
              disabled={status.loading || emailOff}
              className="w-full bg-green-900 text-white text-xs font-medium py-3 rounded-lg hover:bg-green-800 transition disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {status.loading ? 'Sending link...' : 'Send Reset Link'}
            </button>

            <Link
              to="/api/auth/login"
              className="flex items-center justify-center gap-1 text-xs font-medium text-green-800 hover:underline mt-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Login
            </Link>

          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="signup-success text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-3">
              {status.success}
            </p>
            <p className="text-xs text-gray-500">
              Didn't get the email? Check your spam folder, or{' '}
              <button
                type="button"
                onClick={() => setStatus({ loading: false, error: '', success: '' })}
                className="font-semibold text-green-800 underline hover:text-green-900"
              >
                try again
              </button>.
            </p>
            <Link
              to="/api/auth/login"
              className="flex items-center justify-center gap-1 text-xs font-medium text-green-800 hover:underline mt-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Login
            </Link>
          </div>
        )}

      </div>
    </div>
  )
}

export default ResetPassword
