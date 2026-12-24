import type { Portfolio } from '@/types/api';
import { client } from './client';

/**
 * GET /portfolios — ASSUMED CONTRACT, backend endpoint does not exist yet.
 *
 * Verified 2026-12-24 against pradyumna-001/FinAgent main: there is no
 * portfolios route (app/api/routes/ has no portfolios module); the open
 * backend issue "Portfolios endpoint for the trigger flow" asks for an
 * auth-scoped endpoint listing the user's portfolios (id, name, tickers).
 * This client implements exactly that expected shape so the trigger flow
 * works the day the endpoint lands; until then the modal surfaces the
 * request error instead of inventing portfolios.
 */
export async function listPortfolios(): Promise<Portfolio[]> {
    const { data } = await client.get<Portfolio[]>('/portfolios');
    return data;
}
