import type { Metadata } from 'next';
import RegisterForm from './RegisterForm';

/** /register 静态壳（metadata；表单为 client 组件，见 RegisterForm.tsx） */
export const metadata: Metadata = {
  title: 'Create account',
  description: 'Sign in to Makimoo with your Shopify account — no password needed.',
};

export default function RegisterPage() {
  return <RegisterForm />;
}
