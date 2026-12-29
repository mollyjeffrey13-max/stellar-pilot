import { handleParse } from '../server/parse.ts';

/** Serverless entry point (Vercel Node runtime). */
export async function POST(request: Request) {
  const out = await handleParse('POST', (await request.text()).slice(0, 4000), process.env);
  return Response.json(out.body, { status: out.status });
}
