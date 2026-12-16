import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in · Form' };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 p-6">
      <div className="space-y-2">
        <div className="grid size-14 place-items-center rounded-2xl bg-primary text-2xl font-black text-primary-foreground">F</div>
        <h1 className="text-3xl font-bold tracking-tight">Form</h1>
        <p className="text-muted-foreground">Private training log. Sign in with a one-time code.</p>
      </div>
      <LoginForm />
    </main>
  );
}
