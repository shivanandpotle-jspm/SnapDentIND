import ResetPasswordView from '../components/ResetPasswordView';
import { resetPassword } from '../api/auth';

export default function ResetPassword() {
  return (
    <ResetPasswordView
      icon="key"
      title="Set New Password"
      subtitle="Enter a new password for your SnapDent India account"
      loginPath="/login"
      loginLabel="Sign In"
      forgotPath="/forgot-password"
      onResetSubmit={resetPassword}
    />
  );
}
