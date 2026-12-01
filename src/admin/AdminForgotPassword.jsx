import ForgotPasswordView from '../components/ForgotPasswordView';
import { adminForgotPassword } from '../api/auth';

export default function AdminForgotPassword() {
  return (
    <ForgotPasswordView
      icon="admin_panel_settings"
      title="Admin Password Recovery"
      subtitle="Enter your administrator email address to receive a secure reset link"
      placeholder="Enter administrator email"
      loginPath="/admin/login"
      loginLabel="Admin Login"
      onSubmitEmail={adminForgotPassword}
      isAdmin
    />
  );
}
