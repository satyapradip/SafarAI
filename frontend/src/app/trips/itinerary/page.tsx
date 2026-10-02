import { redirect } from 'next/navigation';

export default async function ItineraryRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const resolved = await searchParams;
  const intentSession = (resolved?.intentSession as string) || '';
  const targetId = intentSession || 'active-corridor';

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(resolved || {})) {
    if (value !== undefined) {
      if (Array.isArray(value)) {
        value.forEach((v) => params.append(key, v));
      } else {
        params.set(key, value);
      }
    }
  }

  const queryStr = params.toString();
  redirect(`/trips/${targetId}${queryStr ? `?${queryStr}` : ''}`);
}
