'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CalendarDays, Loader2, RotateCw, UsersRound } from 'lucide-react';
import { getNewcomerRecords, type NewcomerRecord } from '../../services/memberService';

interface NewcomersDashboardProps {
  refreshKey: number;
}

function formatDate(value: string | null) {
  if (!value) return 'Not provided';

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-700">{value || 'Not provided'}</dd>
    </div>
  );
}

export default function NewcomersDashboard({ refreshKey }: NewcomersDashboardProps) {
  const [newcomers, setNewcomers] = useState<NewcomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadNewcomers() {
      setLoading(true);
      setError(null);

      try {
        const records = await getNewcomerRecords();
        if (active) setNewcomers(records);
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load newcomer records.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNewcomers();
    return () => {
      active = false;
    };
  }, [refreshKey, retryKey]);

  return (
    <section className="w-full max-w-6xl rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#3D0908]">Welcome &amp; connect</p>
          <h2 className="mt-1 text-xl font-black text-slate-900">Newcomer Directory</h2>
          <p className="mt-1 text-sm text-slate-500">Contact details, visit information, and linked service.</p>
        </div>
        {!loading && !error && (
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#3D0908]/5 px-3 py-1.5 text-xs font-bold text-[#3D0908]">
            <UsersRound className="h-4 w-4" />
            {newcomers.length} {newcomers.length === 1 ? 'newcomer' : 'newcomers'}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading newcomer records...
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
          <button
            type="button"
            onClick={() => setRetryKey((key) => key + 1)}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-red-800 shadow-sm ring-1 ring-red-200"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : newcomers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center">
          <UsersRound className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-600">No newcomer records yet.</p>
          <p className="mt-1 text-xs text-slate-400">New registrations will appear here.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {newcomers.map((person) => (
            <article key={person.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="break-words text-base font-black text-slate-900">{person.full_name}</h3>
                  {person.phone_number ? (
                    <a href={`tel:${person.phone_number}`} className="mt-1 inline-block text-sm font-semibold text-[#3D0908] hover:underline">
                      {person.phone_number}
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-slate-500">No phone provided</p>
                  )}
                  {person.email_address && <p className="mt-1 break-all text-xs text-slate-500">{person.email_address}</p>}
                </div>
                <div className="shrink-0 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                  <span className="block text-[9px] uppercase tracking-wider text-amber-700">Date added</span>
                  <span className="mt-0.5 inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {formatDate(person.visit_date)}
                  </span>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
                <Detail label="Gender" value={person.gender} />
                <Detail label="Date of birth" value={formatDate(person.dob)} />
                <Detail label="Residence" value={person.residence} />
                <Detail label="Occupation / institution" value={person.occupation} />
                <Detail
                  label="How they heard"
                  value={[person.heard_through, person.heard_details].filter(Boolean).join(': ') || null}
                />
                <Detail
                  label="Service"
                  value={person.service ? `${person.service.service_type} · ${formatDate(person.service.service_date)}` : null}
                />
                <Detail label="Facebook" value={person.facebook} />
                <Detail label="X (Twitter)" value={person.twitter} />
                <Detail label="WhatsApp" value={person.whatsapp} />
              </dl>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
