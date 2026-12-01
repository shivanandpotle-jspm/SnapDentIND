import ResetPasswordView from '../components/ResetPasswordView';
import { adminResetPassword } from '../api/auth';

export default function AdminResetPassword() {
  return (
    <ResetPasswordView
      icon="verified_user"
      title="Reset Admin Password"
      subtitle="Set a new password for your SnapDent India administrator account"
      loginPath="/admin/login"
      loginLabel="Admin Login"
      forgotPath="/admin/forgot-password"
      onResetSubmit={adminResetPassword}
      isAdmin
    />
  );
}
