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

    const inputClassName = 'mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text-h)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-border)] disabled:opacity-60';
    const labelClassName = 'block text-left text-sm font-medium text-[var(--text-h)]';
    const errorClassName = 'mt-1 text-left text-sm text-[var(--sell)]';

    return (
        <form onSubmit={onSubmit} noValidate className="flex w-full flex-col gap-4">
            <div>
                <label htmlFor="email" className={labelClassName}>Email</label>
                <input id="email" type="email" autoComplete="email" className={inputClassName} {...register('email')} disabled={isSubmitting} />
                {errors.email && <p role="alert" className={errorClassName}>{errors.email.message}</p>}
            </div>
            <div>
                <label htmlFor="password" className={labelClassName}>Password</label>
                <input id="password" type="password" autoComplete="current-password" className={inputClassName} {...register('password')} disabled={isSubmitting} />
                {errors.password && <p role="alert" className={errorClassName}>{errors.password.message}</p>}
            </div>
            <button type='submit' disabled={isSubmitting} className="w-full rounded-md bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)] disabled:opacity-60">
                {isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
        </form>
    );
}
