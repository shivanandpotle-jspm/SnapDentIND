import ForgotPasswordView from '../components/ForgotPasswordView';
import { forgotPassword } from '../api/auth';

export default function ForgotPassword() {
  return (
    <ForgotPasswordView
      icon="lock_reset"
      title="Forgot Password"
      subtitle="Enter your registered email address to receive a password reset link"
      placeholder="you@example.com"
      loginPath="/login"
      loginLabel="Sign In"
      onSubmitEmail={forgotPassword}
    />
  );
}
