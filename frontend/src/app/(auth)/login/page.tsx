'use client';

import { useState } from 'react';
import { useForm as useRHForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { useUserStore } from '@/store/useUserStore';
import { authService, getApiErrorMessage } from '@/services/auth.api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setAuth = useUserStore((state) => state.setAuth);
  const router = useRouter();

  const { register, handleSubmit, formState: { errors } } = useRHForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormValues) => {
    setLoading(true);
    setError('');
    try {
      const response = await authService.login(data);
      if (response.success && response.data) {
        setAuth(response.data.user, response.data.accessToken, response.data.refreshToken);
        router.push('/run');
      } else {
        setError(response.message || 'Login failed');
      }
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'An error occurred during login'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="auth-card">
      <CardHeader className="space-y-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Log in</h1>
        <CardDescription>
          Access your map and activity history.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-rose-400/40 bg-rose-950/60 p-3 text-sm text-rose-100">
              {error}
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="email" className="text-sm font-medium">Email address</label>
            <Input
              type="email"
              id="email"
              autoComplete="email"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...register('email')}
            />
            {errors.email && <p id="email-error" className="text-xs text-[var(--color-destructive)]">{errors.email.message}</p>}
          </div>
          <div className="space-y-1">
            <label htmlFor="password" className="text-sm font-medium">Password</label>
            <Input
              type="password"
              id="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...register('password')}
            />
            {errors.password && <p id="password-error" className="text-xs text-[var(--color-destructive)]">{errors.password.message}</p>}
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Signing In...' : 'Log in'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="flex justify-center">
        <p className="text-sm text-[var(--color-foreground)]/60">
          Don&apos;t have an account? <Link href="/register" className="text-[var(--color-primary)] hover:underline font-medium">Create an account</Link>
        </p>
      </CardFooter>
    </Card>
  );
}
