import { Outlet } from 'react-router-dom';

export default function AuthLayout() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-gray-200 p-8">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-lg bg-primary-600 flex items-center justify-center text-white text-xl mx-auto mb-3">LM</div>
          <h2 className="text-xl font-bold text-gray-800">Life Manager</h2>
          <p className="text-sm text-gray-500">Đăng nhập để tiếp tục</p>
        </div>
        <Outlet />
      </div>
    </div>
  );
}