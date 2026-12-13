import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, setSession } from '../../../api/auth.js';
import { Input } from '../../../components/ui/Input.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { InstallAppButton } from '../../../components/pwa/InstallAppButton.jsx';

const schema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập email hoặc tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export default function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { identifier: '', password: '' },
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setError(null);
    try {
      const payload = data.identifier.includes('@')
        ? { email: data.identifier, password: data.password }
        : { username: data.identifier.normalize('NFC'), password: data.password };
      const res = await authApi.login(payload);
      await setSession(res);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <Input
        label="Email hoặc tên đăng nhập"
        type="text"
        autoComplete="username"
        placeholder="email@example.com"
        error={errors.identifier?.message}
        {...register('identifier')}
      />
      <Input
        label="Mật khẩu"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <div className="flex justify-end -mt-2">
        <Link className="text-xs text-primary-700 hover:underline" to="/forgot-password">
          Quên mật khẩu?
        </Link>
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
      </Button>
      <p className="text-center text-sm text-gray-500">
        Chưa có tài khoản?{' '}
        <Link className="text-primary-700 hover:underline" to="/register">
          Đăng ký ngay
        </Link>
      </p>

      <div className="rounded-xl border border-primary-100 bg-primary-50/60 p-3 dark:border-primary-700/30 dark:bg-primary-700/10">
        <p className="text-center text-xs font-semibold text-primary-700 dark:text-[#9AD3A0]">
          Dùng Life Manager như ứng dụng
        </p>
        <p className="mt-0.5 text-center text-[11px] text-primary-700/80 dark:text-[#9AD3A0]/70">
          Mở nhanh từ màn hình chính và vẫn dùng được khi mất mạng.
        </p>
        <InstallAppButton
          align="center"
          className="mt-2"
          buttonClassName="w-full justify-center text-sm"
        />
      </div>
    </form>
  );
}
