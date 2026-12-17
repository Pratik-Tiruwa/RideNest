'use client'
import React, { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CircleDashed, X } from 'lucide-react'
import Image from 'next/image'
import { Mail } from 'lucide-react'
import { Lock } from 'lucide-react'
import { User } from 'lucide-react'
import axios from 'axios'
import { signIn } from 'next-auth/react'
import { useDispatch } from 'react-redux'
import { setUserData } from '@/redux/userSlice'
import { useRouter } from 'next/navigation'


type propType = {
  isOpen: boolean,
  onClose: () => void
}

type setStep = "login" | "signup" | "otp"

const AuthModel = ({ isOpen, onClose }: propType) => {

  const [step, setStep] = useState<setStep>('login')
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [otp, setOtp] = useState(["", "", "", "", "", ""])
  const [retryAfter, setRetryAfter] = useState(0);

  const isCountingDown = retryAfter > 0;

  useEffect(() => {
    if (!isCountingDown) return;

    const timer = setInterval(() => {
      setRetryAfter((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [isCountingDown]);

  useEffect(() => {
    if (isOpen && step === "otp") {
      const timer = setTimeout(() => {
        document.getElementById("otp-0")?.focus();
      }, 150)

      return () => {
        clearTimeout(timer);
      }
    }
  }, [isOpen, step])


  const handleApiError = (err: any) => {
    if (err?.response?.status === 429) {
      const bodyVal = Number(err.response?.data?.retryAfterSeconds);
      const headerVal = Number(err.response?.headers?.["retry-after"]);
      const seconds = Number.isFinite(bodyVal) && bodyVal > 0
        ? bodyVal
        : Number.isFinite(headerVal) && headerVal > 0
          ? headerVal
          : 60;

      setRetryAfter(seconds);
      setError("");
      return;
    }

    setError(err?.response?.data?.message ?? "Something went wrong");
  };


  const handleSignUp = async () => {
    if (retryAfter > 0) return;
    setLoading(true)
    setError("");
    try {
      await axios.post("/api/auth/register", {
        name, email, password
      })
      setStep("otp")
      // onClose()
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setLoading(false);
    }
  };


  const handleVerifyEmail = async () => {
    if (retryAfter > 0) return;
    setLoading(true)
    setError("");
    try {
      await axios.post("/api/auth/verify-email", {
        email, otp: otp.join("")
      })
      setOtp(["", "", "", "", "", ""])
      setStep("login")
    } catch (error: any) {
      handleApiError(error);
    } finally {
      setLoading(false);
    }
  }

  const dispatch = useDispatch();
  const router = useRouter();

  const handleLogin = async () => {
    setLoading(true)
    setError("")
    try {
      const res = await signIn("credentials", {
        email, password, redirect: false
      })
      if (res?.error) {
        setLoading(false)
        setError("Invalid email or password")
      } else if (res?.ok) {
        const { data } = await axios.get('/api/user/me');
        dispatch(setUserData(data))
        router.refresh();
        setLoading(false)
        onClose()
      }
    } catch (err: any) {
      setLoading(false)
      setError("Login failed")
    }
  }

  const handleGoogleLogin = async () => {
    await signIn("google")
  }

  const handleChangeOtp = (index: number, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, "");

    if (!digits) {
      const updated = [...otp];
      updated[index] = "";
      setOtp(updated)
      return;
    }

    if (digits.length >= otp.length) {
      const updated = ["", "", "", "", "", ""];
      digits.slice(0, otp.length).split("").forEach((char, idx) => {
        updated[idx] = char;
      });
      setOtp(updated)


      document.getElementById(`otp-${otp.length - 1}`)?.focus();
      return;
    }


    const singleDigit = digits.length > 1 ? digits.slice(-1) : digits;

    const updated = [...otp];
    updated[index] = singleDigit;
    setOtp(updated);

    if (index < otp.length - 1) {

      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };


  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {

    if (e.key === "Backspace") {
      e.preventDefault();

      const updated = [...otp];
      if (updated[index]) {
        updated[index] = "";
        setOtp(updated)
      } else if (index > 0) {
        updated[index - 1] = "";
        setOtp(updated)


        document.getElementById(`otp-${index - 1}`)?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();


      document.getElementById(`otp-${index - 1}`)?.focus();
    } else if (e.key === "ArrowRight" && index < otp.length - 1) {
      e.preventDefault();

      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();

    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, otp.length);

    if (!pasted) return;

    const updated = ["", "", "", "", "", ""];
    pasted.split("").forEach((char, idx) => {
      updated[idx] = char;
    });

    setOtp(updated);
    const focusIdx = Math.min(pasted.length, otp.length - 1)

    document.getElementById(`otp-${focusIdx}`)?.focus();
  };


  const activeAuthError = retryAfter > 0
    ? `Too many requests. Please try again in ${retryAfter} seconds.`
    : error;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className='fixed inset-0 z-90 bg-black/80 backdrop-blur-md'
          >

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 40 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              exit={{ opacity: 0, scale: 0.95, y: 40 }}
              className='fixed inset-0 z-100 flex items-center justify-center px-4'
            >

              <div className='relative w-full max-w-md rounded-3xl bg-white border border-black/10 shadow-[0_40px_100px-rgba(0,0,0,0.35)] p-6 sm:p-8 text-black'>

                <div className='absolute right-4 top-4 text-gray-500 hover:text-bl transition' onClick={onClose} >
                  <X size={20} />
                </div>

                <div className='mb-6 text-center'>
                  <h1 className='text-3xl font-extrabold tracking-widest'>RideNest</h1>
                  <p className='mt-1 text-xs text-gray-500'>Premium Vehicle Booking</p>
                </div>

                <button className='w-full h-11 rounded-xl 
                flex items-center justify-center gap-3
                text-sm font-semibold 
                hover:bg-black hover:text-white
                transition'
                  onClick={handleGoogleLogin}
                >
                  <Image src={"/google.png"} alt='google' width={20} height={20} />
                  Continue with Google
                </button>

                <div className='flex items-center gap-4 my-6'>
                  <div className='flex-1 h-px bg-black/10' />
                  <div className='text-xs text-gray-500'>OR</div>
                  <div className='flex-1 h-px bg-black/10' />
                </div>

                <div>
                  {step == "login" && (
                    <motion.div
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                    >
                      <h1 className='text-xl font-semibold'>Welcome back</h1>
                      <div className='mt-5 space-y-4'>
                        <div className='flex items-center gap-3 border border-black/20 rounded-xl px-4 py-3'>
                          <Mail size={18} className='text-gray-500' />
                          <input type="email" placeholder='Email' className='w-full bg-transparent outline-none text-sm'
                            onChange={(e) => setEmail(e.target.value)}
                            value={email}
                          />
                        </div>

                        <div className='flex items-center gap-3 border border-black/20 rounded-xl px-4 py-3'>
                          <Lock size={18} className='text-gray-500' />
                          <input type="password" placeholder='Password' className='w-full bg-transparent outline-none text-sm'
                            onChange={(e) => setPassword(e.target.value)}
                            value={password}
                          />
                        </div>

                        {error && <p className='text-red-500'>*{error}</p>}

                        <button className='w-full h-11 rounded-xl bg-black text-white font-semibold hover:bg-gray-900 transition flex items-center justify-center' onClick={handleLogin}>{!loading ? "Login" : <CircleDashed size={18} color='white' className='animate-spin' />}</button>

                      </div>
                      <p className='mt-6 text-center text-sm text-gray-500'>Don't have an account ? <span onClick={() => { setError(""); setStep("signup"); }} className='text-black font-medium hover:underline cursor-pointer'>Sign Up</span></p>

                    </motion.div>
                  )}

                  {step == "signup" && (
                    <motion.div
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                    >
                      <h1 className='text-xl font-semibold'>Create Account</h1>
                      <div className='mt-5 space-y-4'>

                        <div className='flex items-center gap-3 border border-black/20 rounded-xl px-4 py-3'>
                          <User size={18} className='text-gray-500' />
                          <input type="text" placeholder='Full Name' className='w-full bg-transparent outline-none text-sm'
                            onChange={(e) => setName(e.target.value)}
                            value={name}
                          />
                        </div>

                        <div className='flex items-center gap-3 border border-black/20 rounded-xl px-4 py-3'>
                          <Mail size={18} className='text-gray-500' />
                          <input type="email" placeholder='Email' className='w-full bg-transparent outline-none text-sm'
                            onChange={(e) => setEmail(e.target.value)}
                            value={email}
                          />
                        </div>

                        <div className='flex items-center gap-3 border border-black/20 rounded-xl px-4 py-3'>
                          <Lock size={18} className='text-gray-500' />
                          <input type="password" placeholder='Password' className='w-full bg-transparent outline-none text-sm'
                            onChange={(e) => setPassword(e.target.value)}
                            value={password}
                          />
                        </div>

                        {activeAuthError && <p className='text-red-500 text-sm'>*{activeAuthError}</p>}

                        <button
                          className='w-full h-11 rounded-xl bg-black text-white font-semibold hover:bg-gray-900 transition flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed'
                          disabled={loading || retryAfter > 0}
                          onClick={handleSignUp}
                        >
                          {!loading ? "Send otp" : <CircleDashed size={18} color='white' className='animate-spin' />}
                        </button>

                      </div>
                      <p className='mt-6 text-center text-sm text-gray-500'>Already have an account ? <span onClick={() => { setError(""); setStep("login"); }} className='text-black font-medium hover:underline cursor-pointer'>Login</span></p>

                    </motion.div>
                  )}

                  {step == "otp" && (
                    <motion.div
                      key="otp"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                    >

                      <h2 className='text-xl font-semibold'>Verify Email</h2>

                      <div className='mt-6 flex justify-between gap-2'>
                        {otp.map((digit, i) => (
                          <input
                            key={i}
                            id={`otp-${i}`}
                            type='text'
                            inputMode='numeric'
                            autoComplete={i === 0 ? "one-time-code" : "off"}
                            autoFocus={i === 0}
                            value={digit}
                            className='w-10 h-12 sm:w-12 text-center text-lg font-semibold rounded-xl bg-white border border-black/20 focus:border-black outline-none transition'
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleChangeOtp(i, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(i, e)}
                            onPaste={handleOtpPaste}
                          />
                        ))}
                      </div>

                      {activeAuthError && <p className='text-red-500 text-sm mt-3'>*{activeAuthError}</p>}

                      <button
                        className='mt-6 w-full h-11 rounded-xl bg-black text-white font-semibold hover:bg-gray-900 transition flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed'
                        disabled={loading || retryAfter > 0}
                        onClick={handleVerifyEmail}
                      >
                        {!loading ? "Verify OTP and Create Account" : <CircleDashed size={18} color='white' className='animate-spin' />}
                      </button>

                    </motion.div>
                  )}
                </div>

              </div>

            </motion.div>

          </motion.div>
        </>
      )}
    </AnimatePresence>

  )
}

export default AuthModel