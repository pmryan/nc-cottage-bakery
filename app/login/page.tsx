import { LoginForm } from './LoginForm';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const initialError = params.error
    ? 'This sign-in link is invalid or has expired. Request a new one.'
    : undefined;
  return <LoginForm initialError={initialError} />;
}
