'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, LoaderCircle, Search, UserPlus, UsersRound } from 'lucide-react';
import { getOrCreateService } from '../../services/attendanceService';
import { supabase } from '../../utils/supabase';

interface ConferenceMember {
  id: string;
  full_name: string;
  phone?: string | null;
  phone_number?: string | null;
}

interface ConferenceAttendee {
  id: string;
  member_id: string | null;
  full_name: string;
  branch_name: string;
  phone_number: string | null;
}

interface ConferenceServiceRegistration {
  id: string;
  attendee_id: string;
  service_key: string;
  checked_in_at: string | null;
  synced_attendance: boolean;
}

interface ConferenceRegistrationProps {
  members: ConferenceMember[];
  onSundayAttendanceChange: (serviceId: string) => void;
}

const CONFERENCE_SERVICES = [
  { key: 'ministers-conference', name: 'Ministers Conference', day: 'Thursday, Dec 3', time: '6:00 PM – 8:00 PM' },
  { key: 'testimonies-birthings-service', name: 'Testimonies Birthings Service', day: 'Friday, Dec 4', time: '6:00 PM – 8:00 PM' },
  { key: 'flamboyant-ladies-conference', name: 'Flamboyant Ladies Conference', day: 'Saturday, Dec 5', time: '12:00 PM – 4:00 PM' },
  { key: 'men-of-purpose-conference', name: 'Men of Purpose Conference', day: 'Saturday, Dec 5', time: '12:30 PM – 4:30 PM' },
  { key: 'new-season-activation-service', name: 'New Season Activation Service', day: 'Sunday, Dec 6', time: '8:00 AM – 10:30 AM' },
  { key: 'marriage-courtship-relationship-conference', name: 'Marriage, Courtship & Relationship Conference', day: 'Sunday, Dec 6', time: '12:00 PM – 4:30 PM' },
] as const;

const SUNDAY_SERVICE_KEY = 'new-season-activation-service';
const SUNDAY_SERVICE_DATE = '2026-12-06';

export default function ConferenceRegistration({
  members,
  onSundayAttendanceChange,
}: ConferenceRegistrationProps) {
  const [attendees, setAttendees] = useState<ConferenceAttendee[]>([]);
  const [registrations, setRegistrations] = useState<ConferenceServiceRegistration[]>([]);
  const [selectedServiceKey, setSelectedServiceKey] = useState<string>(CONFERENCE_SERVICES[0].key);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMember, setSelectedMember] = useState<ConferenceMember | null>(null);
  const [registrationType, setRegistrationType] = useState<'mzuzu' | 'other'>('mzuzu');
  const [externalName, setExternalName] = useState('');
  const [externalBranch, setExternalBranch] = useState('');
  const [externalPhone, setExternalPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadRoster = async () => {
      setLoading(true);
      setErrorMessage(null);

      const { data: attendeeData, error: attendeeError } = await supabase
        .from('conference_attendees')
        .select('id, member_id, full_name, branch_name, phone_number')
        .order('full_name', { ascending: true });

      if (attendeeError) {
        if (!cancelled) {
          setErrorMessage(`Could not load conference registrants: ${attendeeError.message}`);
          setLoading(false);
        }
        return;
      }

      const { data: registrationData, error: registrationError } = await supabase
        .from('conference_service_registrations')
        .select('id, attendee_id, service_key, checked_in_at, synced_attendance');

      if (registrationError) {
        if (!cancelled) {
          setErrorMessage(`Could not load service registrations: ${registrationError.message}`);
          setLoading(false);
        }
        return;
      }

      if (!cancelled) {
        setAttendees((attendeeData || []) as ConferenceAttendee[]);
        setRegistrations((registrationData || []) as ConferenceServiceRegistration[]);
        setLoading(false);
      }
    };

    void loadRoster();
    return () => {
      cancelled = true;
    };
  }, [reloadVersion]);

  const matchingMembers = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    if (query.length < 2) return [];
    return members
      .filter(member => `${member.full_name} ${member.phone || member.phone_number || ''}`.toLowerCase().includes(query))
      .slice(0, 8);
  }, [memberSearch, members]);

  const serviceRegistrations = registrations.filter(registration => registration.service_key === selectedServiceKey);
  const serviceAttendees = attendees.filter(attendee =>
    serviceRegistrations.some(registration => registration.attendee_id === attendee.id)
  );
  const selectedService = CONFERENCE_SERVICES.find(service => service.key === selectedServiceKey) || CONFERENCE_SERVICES[0];
  const checkedInCount = serviceRegistrations.filter(registration => registration.checked_in_at).length;

  const resetForm = () => {
    setMemberSearch('');
    setSelectedMember(null);
    setExternalName('');
    setExternalBranch('');
    setExternalPhone('');
    setSelectedServices([]);
  };

  const registerAttendee = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (selectedServices.length === 0) {
      setErrorMessage('Select at least one conference service for this person.');
      return;
    }

    if (registrationType === 'mzuzu' && !selectedMember) {
      setErrorMessage('Find and select a Mzuzu Branch member first.');
      return;
    }

    if (registrationType === 'other' && (!externalName.trim() || !externalBranch.trim())) {
      setErrorMessage('Enter the attendee’s full name and branch.');
      return;
    }

    setSaving(true);
    let attendeeId: string;

    if (registrationType === 'mzuzu' && selectedMember) {
      const { data: existingAttendee, error: lookupError } = await supabase
        .from('conference_attendees')
        .select('id')
        .eq('member_id', selectedMember.id)
        .maybeSingle();

      if (lookupError) {
        setErrorMessage(`Could not check this member’s conference record: ${lookupError.message}`);
        setSaving(false);
        return;
      }

      if (existingAttendee) {
        attendeeId = existingAttendee.id;
      } else {
        const { data: newAttendee, error: createError } = await supabase
          .from('conference_attendees')
          .insert([{
            member_id: selectedMember.id,
            full_name: selectedMember.full_name,
            branch_name: 'Mzuzu Branch',
            phone_number: selectedMember.phone || selectedMember.phone_number || null,
          }])
          .select('id')
          .single();

        if (createError || !newAttendee) {
          setErrorMessage(`Could not add this member to the conference: ${createError?.message || 'No attendee record was returned.'}`);
          setSaving(false);
          return;
        }
        attendeeId = newAttendee.id;
      }
    } else {
      const { data: newAttendee, error: createError } = await supabase
        .from('conference_attendees')
        .insert([{
          member_id: null,
          full_name: externalName.trim(),
          branch_name: externalBranch.trim(),
          phone_number: externalPhone.trim() || null,
        }])
        .select('id')
        .single();

      if (createError || !newAttendee) {
        setErrorMessage(`Could not add this attendee: ${createError?.message || 'No attendee record was returned.'}`);
        setSaving(false);
        return;
      }
      attendeeId = newAttendee.id;
    }

    const serviceRows = selectedServices.map(serviceKey => ({
      attendee_id: attendeeId,
      service_key: serviceKey,
    }));
    const { error: registrationError } = await supabase
      .from('conference_service_registrations')
      .upsert(serviceRows, { onConflict: 'attendee_id,service_key', ignoreDuplicates: true });

    setSaving(false);
    if (registrationError) {
      setErrorMessage(`Could not save service registrations: ${registrationError.message}`);
      return;
    }

    setSuccessMessage('Conference registration saved.');
    resetForm();
    setReloadVersion(version => version + 1);
  };

  const toggleService = (serviceKey: string) => {
    setSelectedServices(current =>
      current.includes(serviceKey)
        ? current.filter(key => key !== serviceKey)
        : [...current, serviceKey]
    );
  };

  const toggleCheckIn = async (attendee: ConferenceAttendee, registration: ConferenceServiceRegistration) => {
    if (saving) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    let sundayServiceId: string | null = null;
    let createdSundayAttendance = false;
    let removedSundayAttendance = false;

    if (!registration.checked_in_at && selectedServiceKey === SUNDAY_SERVICE_KEY && attendee.member_id) {
      sundayServiceId = await getOrCreateService(SUNDAY_SERVICE_DATE, 'Sunday Service');
      if (!sundayServiceId) {
        setErrorMessage('Could not prepare the Dec 6 Sunday service attendance record.');
        setSaving(false);
        return;
      }

      const { data: existingAttendance, error: lookupError } = await supabase
        .from('attendance')
        .select('member_id')
        .eq('member_id', attendee.member_id)
        .eq('service_id', sundayServiceId)
        .maybeSingle();

      if (lookupError) {
        setErrorMessage(`Could not check Sunday attendance: ${lookupError.message}`);
        setSaving(false);
        return;
      }

      if (!existingAttendance) {
        const { error: attendanceError } = await supabase
          .from('attendance')
          .insert([{ member_id: attendee.member_id, service_id: sundayServiceId }]);

        if (attendanceError && attendanceError.code !== '23505') {
          setErrorMessage(`Could not sync this check-in to Sunday attendance: ${attendanceError.message}`);
          setSaving(false);
          return;
        }
        createdSundayAttendance = !attendanceError;
      }
    }

    if (registration.checked_in_at && registration.synced_attendance && attendee.member_id) {
      sundayServiceId = await getOrCreateService(SUNDAY_SERVICE_DATE, 'Sunday Service');
      if (!sundayServiceId) {
        setErrorMessage('Could not prepare the Dec 6 Sunday service attendance record.');
        setSaving(false);
        return;
      }

      const { error: removeAttendanceError } = await supabase
        .from('attendance')
        .delete()
        .eq('member_id', attendee.member_id)
        .eq('service_id', sundayServiceId);

      if (removeAttendanceError) {
        setErrorMessage(`Could not remove the synced Sunday attendance: ${removeAttendanceError.message}`);
        setSaving(false);
        return;
      }
      removedSundayAttendance = true;
    }

    const { error: updateError } = await supabase
      .from('conference_service_registrations')
      .update({
        checked_in_at: registration.checked_in_at ? null : new Date().toISOString(),
        synced_attendance: createdSundayAttendance,
      })
      .eq('id', registration.id);

    if (updateError) {
      if (createdSundayAttendance && sundayServiceId && attendee.member_id) {
        const { error: rollbackError } = await supabase
          .from('attendance')
          .delete()
          .eq('member_id', attendee.member_id)
          .eq('service_id', sundayServiceId);
        if (rollbackError) {
          setErrorMessage(`Could not save the conference check-in (${updateError.message}) or roll back Sunday attendance (${rollbackError.message}).`);
          setSaving(false);
          return;
        }
      }
      if (removedSundayAttendance && sundayServiceId && attendee.member_id) {
        const { error: rollbackError } = await supabase
          .from('attendance')
          .insert([{ member_id: attendee.member_id, service_id: sundayServiceId }]);
        if (rollbackError && rollbackError.code !== '23505') {
          setErrorMessage(`Could not save the conference check-in (${updateError.message}) or restore Sunday attendance (${rollbackError.message}).`);
          setSaving(false);
          return;
        }
      }
      setErrorMessage(`Could not update conference check-in: ${updateError.message}`);
      setSaving(false);
      return;
    }

    setSaving(false);
    setReloadVersion(version => version + 1);
    if (selectedServiceKey === SUNDAY_SERVICE_KEY && attendee.member_id && sundayServiceId) {
      onSundayAttendanceChange(sundayServiceId);
    }
  };

  return (
    <div className="w-full max-w-6xl space-y-5">
      <section className="rounded-2xl bg-[#3D0908] p-5 text-white shadow-lg md:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">December 3–6, 2026</p>
        <h2 className="mt-1 text-xl font-black sm:text-2xl">6 in 1 Conference</h2>
        <p className="mt-2 max-w-3xl text-sm text-white/80">
          Register Mzuzu Branch members and guests from other branches for one or more services. Mark attendance at each service when they arrive.
        </p>
        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CONFERENCE_SERVICES.map(service => {
            const count = registrations.filter(item => item.service_key === service.key).length;
            return (
              <button
                type="button"
                key={service.key}
                onClick={() => setSelectedServiceKey(service.key)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  selectedServiceKey === service.key
                    ? 'border-rfp-gold bg-white/15'
                    : 'border-white/15 bg-black/10 hover:bg-white/10'
                }`}
              >
                <span className="block text-xs font-black">{service.name}</span>
                <span className="mt-1 block text-[11px] text-white/75">{service.day} · {service.time}</span>
                <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-rfp-gold">
                  <UsersRound className="h-3 w-3" /> {count} registered
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <form onSubmit={registerAttendee} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-[#3D0908]/5 p-2 text-[#3D0908]"><UserPlus className="h-5 w-5" /></div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Register an attendee</h3>
              <p className="mt-1 text-xs text-slate-500">Choose their branch and the services they’ll attend.</p>
            </div>
          </div>

          <fieldset className="flex gap-2">
            <legend className="sr-only">Attendee branch</legend>
            <button type="button" onClick={() => setRegistrationType('mzuzu')} className={`flex-1 rounded-lg border px-3 py-2 text-xs font-bold ${registrationType === 'mzuzu' ? 'border-[#3D0908] bg-[#3D0908] text-white' : 'border-slate-200 text-slate-600'}`}>
              Mzuzu Branch
            </button>
            <button type="button" onClick={() => setRegistrationType('other')} className={`flex-1 rounded-lg border px-3 py-2 text-xs font-bold ${registrationType === 'other' ? 'border-[#3D0908] bg-[#3D0908] text-white' : 'border-slate-200 text-slate-600'}`}>
              Other Branch
            </button>
          </fieldset>

          {registrationType === 'mzuzu' ? (
            <div className="relative">
              <label htmlFor="conference-member-search" className="mb-1.5 block text-xs font-bold text-slate-700">Find a Mzuzu member</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="conference-member-search"
                  value={selectedMember ? selectedMember.full_name : memberSearch}
                  onChange={event => {
                    setSelectedMember(null);
                    setMemberSearch(event.target.value);
                  }}
                  placeholder="Search by name or phone"
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#3D0908] focus:ring-2 focus:ring-[#3D0908]/10"
                />
              </div>
              {!selectedMember && matchingMembers.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  {matchingMembers.map(member => (
                    <li key={member.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMember(member);
                          setMemberSearch('');
                        }}
                        className="w-full border-b border-slate-100 px-3 py-2.5 text-left hover:bg-slate-50"
                      >
                        <span className="block text-xs font-bold text-slate-900">{member.full_name}</span>
                        <span className="block text-[11px] text-slate-500">{member.phone || member.phone_number || 'No phone number'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Full name
                <input required value={externalName} onChange={event => setExternalName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-[#3D0908]" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Branch
                <input required value={externalBranch} onChange={event => setExternalBranch(event.target.value)} placeholder="e.g. Lilongwe Branch" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-[#3D0908]" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Phone (optional)
                <input value={externalPhone} onChange={event => setExternalPhone(event.target.value)} type="tel" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-[#3D0908]" />
              </label>
            </div>
          )}

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-slate-700">Register for services</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {CONFERENCE_SERVICES.map(service => (
                <label key={service.key} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 text-xs hover:bg-slate-50">
                  <input type="checkbox" checked={selectedServices.includes(service.key)} onChange={() => toggleService(service.key)} className="mt-0.5 accent-[#3D0908]" />
                  <span>
                    <span className="block font-bold text-slate-800">{service.name}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">{service.day} · {service.time}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <button type="submit" disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#3D0908] px-4 py-3 text-xs font-black uppercase tracking-wide text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Save registration'}
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#3D0908]"><CalendarDays className="h-4 w-4" /><span className="text-[10px] font-bold uppercase tracking-wider">{selectedService.day}</span></div>
              <h3 className="mt-1 text-sm font-black text-slate-900">{selectedService.name}</h3>
              <p className="mt-1 text-xs text-slate-500">{selectedService.time}</p>
            </div>
            <div className="rounded-lg bg-[#3D0908]/5 px-3 py-2 text-xs font-bold text-[#3D0908]">
              Present: {checkedInCount}/{serviceRegistrations.length}
            </div>
          </div>

          {selectedServiceKey === SUNDAY_SERVICE_KEY && (
            <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] leading-relaxed text-emerald-900">
              Checking in a Mzuzu Branch member here also marks them present for the Dec 6 Sunday Service. Guest and other-branch records stay separate.
            </p>
          )}

          {errorMessage && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">{errorMessage}</p>}
          {successMessage && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">{successMessage}</p>}

          <div className="mt-4 max-h-[560px] overflow-y-auto rounded-xl border border-slate-200">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-slate-500">
                <LoaderCircle className="h-4 w-4 animate-spin" /> Loading conference roster…
              </div>
            ) : serviceAttendees.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">No registrations for this service yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {serviceAttendees.map(attendee => {
                  const registration = serviceRegistrations.find(item => item.attendee_id === attendee.id);
                  if (!registration) return null;
                  const checkedIn = Boolean(registration.checked_in_at);
                  return (
                    <li key={attendee.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-slate-900">{attendee.full_name}</p>
                        <p className="mt-1 text-[11px] text-slate-500">{attendee.branch_name}{attendee.phone_number ? ` · ${attendee.phone_number}` : ''}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleCheckIn(attendee, registration)}
                        disabled={saving}
                        className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:opacity-60 ${
                          checkedIn ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' : 'bg-[#3D0908] text-white hover:bg-black'
                        }`}
                      >
                        {checkedIn ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                        {checkedIn ? 'Checked in · Undo' : 'Check in'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
