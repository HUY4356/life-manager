import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../../../api/auth.js';
import { Input } from '../../../components/ui/Input.jsx';
import { Button } from '../../../components/ui/Button.jsx';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.forgotPassword({ email });
      setMessage(res.message || 'Đã gửi mã đặt lại mật khẩu');
      if (res.resetToken) {
        // Chế độ development chưa cấu hình email: hiện token để test nhanh.
        setDevToken(res.resetToken);
        setToken(res.resetToken);
        setStep(2);
      } else {
        // Production: người dùng mở liên kết trong email để đặt lại mật khẩu.
        setEmailSent(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.resetPassword({ token, newPassword });
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <p>{message}</p>
          {devToken && (
            <p className="mt-1 text-xs break-all font-mono">
              Mã khôi phục (dev): <strong>{devToken}</strong>
            </p>
          )}
        </div>
      )}

      {step === 1 ? (
        <form onSubmit={handleRequest} className="space-y-4">
          {emailSent && (
            <p className="text-sm text-gray-600 dark:text-slate-300">
              Vui lòng mở liên kết trong email để đặt mật khẩu mới. Nếu chưa nhận được,
              hãy kiểm tra hộp thư rác hoặc gửi lại yêu cầu.
            </p>
          )}
          <Input
            label="Email tài khoản"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@example.com"
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Đang gửi yêu cầu...' : 'Gửi mã đặt lại mật khẩu'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleReset} className="space-y-4">
          <Input
            label="Mã khôi phục"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Nhập mã nhận được"
          />
          <Input
            label="Mật khẩu mới (tối thiểu 8 ký tự)"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Quay lại
            </Button>
            <Button type="submit" className="flex-1" disabled={loading}>
              {loading ? 'Đang đặt lại...' : 'Xác nhận đổi mật khẩu'}
            </Button>
          </div>
        </form>
      )}

      <p className="text-center text-sm text-gray-500">
        <Link className="text-primary-700 hover:underline" to="/login">
          Quay lại đăng nhập
        </Link>
      </p>
    </div>
  );
}
