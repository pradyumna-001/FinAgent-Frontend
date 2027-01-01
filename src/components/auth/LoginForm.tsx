import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginFormValues } from '@/schemas/login'
import { useAuthStore } from '@/stores/authStore'
import { useApiError } from '@/hooks/useApiError'

export function LoginForm({ onSuccess }: { onSuccess?: () => void }) {
    const handleError = useApiError();
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginFormValues>({
        resolver: zodResolver(loginSchema),
    });
    const login = useAuthStore((state) => state.login);

    const onSubmit = handleSubmit(async (values) => {
        try {
            await login(values.email, values.password);
            onSuccess?.();
        } catch (error) {
            handleError(error, 'Could not sign in. Check your credentials.');
        }
    });

    const inputClassName = (hasError: boolean) =>
        [
            'block min-h-12 w-full rounded-lg border bg-[var(--bg)] px-3.5 py-2.5',
            'text-base text-[var(--text-h)] shadow-sm outline-none transition',
            'placeholder:text-[var(--text)]',
            'focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-border)]',
            'disabled:cursor-not-allowed disabled:bg-[var(--social-bg)] disabled:opacity-60',
            hasError
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500/30 dark:border-red-400 dark:focus:border-red-400'
                : 'border-[var(--border)] hover:border-[var(--accent-border)]',
        ].join(' ');
    const labelClassName = 'mb-1.5 block text-left text-sm font-medium text-[var(--text-h)]';
    const errorClassName = 'mt-1.5 text-left text-sm leading-relaxed text-red-600 dark:text-red-400';

    return (
        <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting} className="flex w-full flex-col gap-5">
            <div>
                <label htmlFor="email" className={labelClassName}>Email</label>
                <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    className={inputClassName(Boolean(errors.email))}
                    {...register('email')}
                    disabled={isSubmitting}
                />
                {errors.email && <p id="email-error" role="alert" className={errorClassName}>{errors.email.message}</p>}
            </div>
            <div>
                <label htmlFor="password" className={labelClassName}>Password</label>
                <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Your password"
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    className={inputClassName(Boolean(errors.password))}
                    {...register('password')}
                    disabled={isSubmitting}
                />
                {errors.password && <p id="password-error" role="alert" className={errorClassName}>{errors.password.message}</p>}
            </div>
            <button
                type="submit"
                disabled={isSubmitting}
                className="mt-1 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] active:brightness-95 disabled:cursor-wait disabled:opacity-70 disabled:hover:brightness-100"
            >
                {isSubmitting && (
                    <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white"
                    />
                )}
                {isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
        </form>
    );
}
