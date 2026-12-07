import { Outlet } from 'react-router-dom';

export default function MainLayout({ children }) {
  return children ?? <Outlet />;
}
