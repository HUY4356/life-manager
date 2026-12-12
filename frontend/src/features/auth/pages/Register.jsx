import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, setSession } from '../../../api/auth.js';
import { Input } from '../../../components/ui/Input.jsx';
import { Button } from '../../../components/ui/Button.jsx';

const usernameField = z.preprocess(
  (v) => (typeof v === 'string' ? v.normalize('NFC') : v),
  z
    .string()
    .trim()
    .max(50, 'Tên đăng nhập tối đa 50 ký tự')
    .refine((v) => v === '' || v.length >= 3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .refine(
      (v) => /^[\p{L}\p{N}_.-]*$/u.test(v),
      'Chỉ gồm chữ cái (kể cả tiếng Việt), số, _, ., -',
    ),
);

const schema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(100),
  email: z.string().trim().email('Email không hợp lệ'),
  username: usernameField.optional(),
  phone: z.string().trim().max(20).optional(),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
});

export default function RegisterPage() {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', username: '', phone: '', password: '' },
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        name: data.name,
        email: data.email,
        password: data.password,
        ...(data.username ? { username: data.username } : {}),
        ...(data.phone ? { phone: data.phone } : {}),
      };
      const session = await authApi.register(payload);
      await setSession(session);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <Input
        label="Họ và tên *"
        autoComplete="name"
        error={errors.name?.message}
        containerClassName="mb-2"
        {...register('name')}
      />
      <Input
        label="Email *"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        containerClassName="mb-2"
        {...register('email')}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Tên đăng nhập (tuỳ chọn)"
          autoComplete="username"
          error={errors.username?.message}
          containerClassName="mb-0"
          {...register('username')}
        />
        <Input
          label="Số điện thoại (tuỳ chọn)"
          type="tel"
          autoComplete="tel"
          error={errors.phone?.message}
          containerClassName="mb-0"
          {...register('phone')}
        />
      </div>
      <Input
        label="Mật khẩu * (tối thiểu 8 ký tự)"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        containerClassName="mb-2"
        {...register('password')}
      />
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
      </Button>
      <p className="text-center text-sm text-gray-500">
        Đã có tài khoản?{' '}
        <Link className="text-primary-700 hover:underline" to="/login">
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}
