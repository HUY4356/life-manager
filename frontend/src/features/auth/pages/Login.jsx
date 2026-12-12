/* Lucian UX/UI Prompt #062 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#062 */

import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, clearSession, setSession } from '../../../api/auth.js';
import { resolveAssetUrl } from '../../../api/client.js';
import { InstallAppButton } from '../../../components/pwa/InstallAppButton.jsx';
import './Login.css';

const MAX_TRIES = 3;

export default function LoginPage() {
  const navigate = useNavigate();
  const baseId = useId();
  const idInputId = `${baseId}-id`;
  const pwInputId = `${baseId}-pw`;
  const idErrId = `${baseId}-id-err`;
  const pwErrId = `${baseId}-pw-err`;

  const cardRef = useRef(null);
  const formRef = useRef(null);
  const hiRef = useRef(null);
  const idInputRef = useRef(null);
  const pwInputRef = useRef(null);
  const enterBtnRef = useRef(null);
  const timersRef = useRef([]);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsOn, setCapsOn] = useState(false);

  const [status, setStatus] = useState('idle'); // 'idle' | 'busy' | 'ok'
  const [signedInUser, setSignedInUser] = useState(null);
  const [signedIn, setSignedIn] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [triesLeft, setTriesLeft] = useState(MAX_TRIES);
  const [idError, setIdError] = useState('');
  const [pwError, setPwError] = useState('');

  const clearTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // Đồng bộ thuộc tính DOM `inert` trên 2 pane theo trạng thái đăng nhập
  useEffect(() => {
    if (formRef.current) formRef.current.inert = signedIn;
    if (hiRef.current) hiRef.current.inert = !signedIn;
  }, [signedIn]);

  const triggerShake = () => {
    const card = cardRef.current;
    setShaking(false);
    if (card) void card.offsetWidth;
    setShaking(true);
  };

  const syncCapsLock = (e) => {
    if (typeof e.getModifierState === 'function') {
      setCapsOn(Boolean(e.getModifierState('CapsLock')));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (status !== 'idle') return;

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      setIdError('Vui lòng nhập email hoặc tên đăng nhập');
      triggerShake();
      idInputRef.current?.focus();
      return;
    }
    if (!password) {
      setPwError('Vui lòng nhập mật khẩu');
      triggerShake();
      pwInputRef.current?.focus();
      return;
    }

    setIdError('');
    setPwError('');
    setStatus('busy');

    try {
      const payload = trimmedId.includes('@')
        ? { email: trimmedId, password }
        : { username: trimmedId, password };

      const res = await authApi.login(payload);
      await setSession(res);

      setSignedInUser(res.user ?? null);
      setStatus('ok');

      const t1 = setTimeout(() => {
        setSignedIn(true);
        const tFocus = setTimeout(() => {
          enterBtnRef.current?.focus({ preventScroll: true });
        }, 60);
        const tNav = setTimeout(() => {
          navigate('/', { replace: true });
        }, 1250);
        timersRef.current.push(tFocus, tNav);
      }, 650);
      timersRef.current.push(t1);
    } catch (err) {
      setStatus('idle');
      const nextLeft = Math.max(0, triesLeft - 1);
      setTriesLeft(nextLeft);

      const apiMsg = err?.message || 'Sai thông tin đăng nhập';
      const errText =
        nextLeft > 0
          ? `${apiMsg} · Còn ${nextLeft} lần thử`
          : `${apiMsg} · Vui lòng kiểm tra lại hoặc đặt lại mật khẩu`;
      setPwError(errText);
      triggerShake();
      pwInputRef.current?.select();
    }
  };

  const handleUseAnotherAccount = async () => {
    clearTimers();
    await clearSession();
    setSignedIn(false);
    setSignedInUser(null);
    setStatus('idle');
    setTriesLeft(MAX_TRIES);
    setPassword('');
    setPwError('');
    setIdError('');
    setTimeout(() => {
      idInputRef.current?.focus({ preventScroll: true });
    }, 60);
  };

  const handleEnterNow = () => {
    clearTimers();
    navigate('/', { replace: true });
  };

  const displayName =
    signedInUser?.name || signedInUser?.username || signedInUser?.email || 'bạn';
  const avatarSrc = resolveAssetUrl(signedInUser?.avatarUrl);
  const avatarInitial = String(displayName).charAt(0).toUpperCase();

  const cardClasses = [
    'u062',
    shaking ? 'shake' : '',
    signedIn ? 'is-in' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const goClasses = [
    'u062-go',
    status === 'busy' ? 'busy' : '',
    status === 'ok' ? 'ok' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="u062-wrap">
      <div
        ref={cardRef}
        className={cardClasses}
        onAnimationEnd={(e) => {
          if (e.target === cardRef.current) setShaking(false);
        }}
      >
        <form
          ref={formRef}
          className="u062-pane u062-login"
          onSubmit={handleSubmit}
          aria-hidden={signedIn}
          noValidate
        >
          <span className="u062-logo" aria-hidden="true">
            LM
          </span>
          <h3>Chào mừng trở lại</h3>
          <p>Đăng nhập vào tài khoản Life Manager</p>

          <div className={`u062-f${idError ? ' bad' : ''}`}>
            <label htmlFor={idInputId}>Email hoặc tên đăng nhập</label>
            <div className="u062-box">
              <input
                id={idInputId}
                ref={idInputRef}
                type="text"
                autoComplete="username"
                placeholder="email@example.com hoặc tên đăng nhập"
                value={identifier}
                aria-invalid={idError ? 'true' : undefined}
                aria-describedby={idError ? idErrId : undefined}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (idError) setIdError('');
                }}
              />
            </div>
            <div className="u062-err">
              <span id={idErrId} role="alert">
                {idError}
              </span>
            </div>
          </div>

          <div className={`u062-f u062-pw${pwError ? ' bad' : ''}`}>
            <label htmlFor={pwInputId}>Mật khẩu</label>
            <span className={`u062-caps${capsOn ? ' on' : ''}`} aria-live="polite">
              Đang bật Caps Lock
            </span>
            <div className="u062-box">
              <input
                id={pwInputId}
                ref={pwInputRef}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                value={password}
                aria-invalid={pwError ? 'true' : undefined}
                aria-describedby={pwErrId}
                onKeyDown={syncCapsLock}
                onKeyUp={syncCapsLock}
                onClick={syncCapsLock}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (pwError) setPwError('');
                }}
              />
              <button
                className="u062-eye"
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <g className="u062-lid">
                    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                    <circle cx="12" cy="12" r="3" />
                  </g>
                  <path className="u062-slash" d="M4 4l16 16" />
                </svg>
              </button>
            </div>
            <div className="u062-err">
              <span id={pwErrId} role="alert">
                {pwError}
              </span>
            </div>
          </div>

          <div className="u062-row">
            <Link to="/forgot-password">Quên mật khẩu?</Link>
          </div>

          <button
            className={goClasses}
            type="submit"
            disabled={status !== 'idle'}
            aria-label={
              status === 'busy'
                ? 'Đang kiểm tra'
                : status === 'ok'
                  ? 'Đăng nhập thành công'
                  : undefined
            }
          >
            <span>Đăng nhập</span>
            <i aria-hidden="true" />
            <svg viewBox="0 0 26 26" aria-hidden="true">
              <path d="M6 13.5l4.5 4.5L20 8.5" />
            </svg>
          </button>

          <p className="u062-sub">
            Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link>
          </p>
        </form>

        <div ref={hiRef} className="u062-pane u062-hi" aria-hidden={!signedIn}>
          <span className="u062-av" aria-hidden="true">
            {avatarSrc ? <img src={avatarSrc} alt="Avatar" /> : avatarInitial}
          </span>
          <h3>Xin chào, {displayName}</h3>
          <p>{signedInUser?.email || 'Đang đưa bạn vào trang tổng quan...'}</p>
          <div className="u062-hi-actions">
            <button
              ref={enterBtnRef}
              type="button"
              className="u062-hi-primary"
              tabIndex={signedIn ? 0 : -1}
              onClick={handleEnterNow}
            >
              Vào ứng dụng ngay
            </button>
            <button
              type="button"
              className="u062-hi-secondary"
              tabIndex={signedIn ? 0 : -1}
              onClick={handleUseAnotherAccount}
            >
              Sử dụng tài khoản khác
            </button>
          </div>
        </div>
          </div>

      <div className="w-full rounded-2xl border border-green-100 bg-white/80 dark:border-slate-800 dark:bg-slate-900/90 p-3.5 shadow-sm backdrop-blur">
        <p className="text-center text-xs font-semibold text-[#228B22] dark:text-[#78C67E]">
          Dùng Life Manager như ứng dụng
        </p>
        <p className="mt-0.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
          Mở nhanh từ màn hình chính và vẫn dùng được khi mất mạng.
        </p>
        <InstallAppButton
          align="center"
          className="mt-2"
          buttonClassName="w-full justify-center text-sm"
        />
      </div>
    </div>
  );
}
