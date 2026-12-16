'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../utils/supabase';
import {
  X,
  HeartHandshake,
  UserPlus,
  PhoneOff,
  Phone,
  CheckCircle2,
  PlusCircle,
  MapPin,
  Calendar,
  Award,
  Link2,
  FileText,
  Sparkles,
} from 'lucide-react';

interface MemberRow {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  raw_category?: string | null;
}

interface MemberOption {
  id: string;
  full_name: string;
  raw_category?: string;
}

interface ServiceOption {
  id: string;
  service_date: string;
  service_type: string;
  week_number?: number | null;
}

interface SoulsWonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (soulName: string, evangelistName: string) => void;
  defaultDate?: string;
  defaultServiceId?: string;
}

const ZONE_OPTIONS = [
  {
    label: 'ZONES',
    options: ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4'],
  },
  {
    label: 'CAMPUSES',
    options: ['MCA', 'Mzuzu Technical', 'MIT', 'MZUNI', 'UNILIA', 'MIJ', 'Wukani', 'Exploits'],
  },
  {
    label: 'OTHER',
    options: ['New Members', 'Other Branches', 'Special Services', 'Unknown Zone'],
  },
];

const SERVICE_TYPE_OPTIONS = [
  'Sunday Service',
  'Midweek Service',
  'Conference',
  'Global Soul Winning',
  'Campus Outreach',
  'Zone / Cell Outreach',
  'Personal Evangelism',
];

const EVENT_PRESETS = [
  'Sunday Service',
  'Midweek Service',
  '6 in 1 Conference',
  'Global Soul Winning',
  'Campus Blitz / Outreach',
  'Zone / Cell Evangelism',
  'Crusade / Revival',
  'One-on-One Evangelism',
];

const QUICK_LOCATIONS = [
  'Church Auditorium',
  'Chimaliro',
  'Luwinga',
  'Katoto',
  'Area 1B',
  'MZUNI',
  'UNILIA',
  'Mchengautuwa',
];

const STATUS_OPTIONS = ['New Convert', 'Encouraged'] as const;

const FOLLOWUP_OPTIONS = [
  'Not Followed Up',
  'Being Followed Up',
  'Followed Up',
] as const;

const AGE_GROUP_OPTIONS = [
  'Under 18 (Teen / Child)',
  '18–25 (Youth)',
  '26–35 (Young Adult)',
  '36–59 (Adult)',
  '60+ (Senior)',
];

const cleanSpaces = (str: string) => str.replace(/\s+/g, ' ').trim();

export default function SoulsWonModal({
  isOpen,
  onClose,
  onSuccess,
  defaultDate,
  defaultServiceId,
}: SoulsWonModalProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const soulInputRef = useRef<HTMLInputElement | null>(null);

  // Section 1: Soul Details
  const [soulName, setSoulName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const [dateWon, setDateWon] = useState(defaultDate || todayStr);
  const [conversionStatus, setConversionStatus] = useState<string>('New Convert');
  const [locationEvent, setLocationEvent] = useState('');
  const [eventName, setEventName] = useState('Global Soul Winning');
  const [contactInfo, setContactInfo] = useState('');
  const [noPhone, setNoPhone] = useState(false);
  const [ageGroup, setAgeGroup] = useState('');
  const [followupStatus, setFollowupStatus] = useState<string>('Not Followed Up');

  // Section 2: Evangelist, Service & Notes
  const [evangelistName, setEvangelistName] = useState('');
  const [evangelistZone, setEvangelistZone] = useState('Zone 1');
  const [serviceEvent, setServiceEvent] = useState('Sunday Service');
  const [selectedServiceId, setSelectedServiceId] = useState(defaultServiceId || '');
  const [notes, setNotes] = useState('');

  // Lookups & UI State
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [availableServices, setAvailableServices] = useState<ServiceOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [batchCount, setBatchCount] = useState(0);
  const [lastSavedBanner, setLastSavedBanner] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setBatchCount(0);
    setLastSavedBanner(null);
    if (defaultDate) setDateWon(defaultDate);
    if (defaultServiceId !== undefined) setSelectedServiceId(defaultServiceId);

    setTimeout(() => {
      soulInputRef.current?.focus();
    }, 60);

    const fetchLookups = async () => {
      const [membersRes, servicesRes] = await Promise.all([
        supabase
          .from('members')
          .select('id, first_name, last_name, raw_category')
          .order('first_name', { ascending: true }),
        supabase
          .from('services')
          .select('id, service_date, service_type, week_number')
          .order('service_date', { ascending: false })
          .limit(30),
      ]);

      if (!membersRes.error && membersRes.data) {
        const formatted: MemberOption[] = (membersRes.data as MemberRow[])
          .map((m) => ({
            id: m.id,
            full_name: cleanSpaces(`${m.first_name || ''} ${m.last_name || ''}`),
            raw_category: m.raw_category ? cleanSpaces(m.raw_category) : '',
          }))
          .filter((m) => m.full_name.length > 0);
        setMembers(formatted);
      }

      if (!servicesRes.error && servicesRes.data) {
        const svcs = servicesRes.data as ServiceOption[];
        setAvailableServices(svcs);

        // Sync Date Won & Service/Event on initial open if defaultServiceId is active
        if (defaultServiceId) {
          const initialSvc = svcs.find((s) => s.id === defaultServiceId);
          if (initialSvc) {
            setDateWon(initialSvc.service_date.split('T')[0]);
            setServiceEvent(initialSvc.service_type);
            setEventName(initialSvc.service_type);
          }
        }
      }
    };

    fetchLookups();
  }, [isOpen, defaultDate, defaultServiceId]);

  const handleEvangelistChange = (val: string) => {
    setEvangelistName(val);
    const normalizedInput = cleanSpaces(val).toLowerCase();
    const matched = members.find(
      (m) => m.full_name.toLowerCase() === normalizedInput
    );
    if (matched?.raw_category) {
      const cat = matched.raw_category;
      const matchedZone = ZONE_OPTIONS.flatMap((g) => g.options).find(
        (opt) => opt.toLowerCase() === cat.toLowerCase()
      );
      if (matchedZone) {
        setEvangelistZone(matchedZone);
      }
    }
  };

  const handleServiceLinkChange = (svcId: string) => {
    setSelectedServiceId(svcId);
    const matchedSvc = availableServices.find((s) => s.id === svcId);
    if (matchedSvc) {
      setDateWon(matchedSvc.service_date.split('T')[0]);
      setServiceEvent(matchedSvc.service_type);
      setEventName(matchedSvc.service_type);
    }
  };

  const handleToggleNoPhone = () => {
    const next = !noPhone;
    setNoPhone(next);
    if (next) {
      setContactInfo('NP');
    } else if (contactInfo === 'NP') {
      setContactInfo('');
    }
  };

  const saveRecord = async (keepContextForNext: boolean) => {
    const cleanedSoulName = cleanSpaces(soulName);
    const cleanedEvangelist = cleanSpaces(evangelistName);

    if (!cleanedSoulName) {
      alert('Please enter the Name of the Soul.');
      return;
    }
    if (!cleanedEvangelist) {
      alert('Please enter the Evangelist Name (person who won the soul).');
      return;
    }

    setSaving(true);
    setLastSavedBanner(null);

    const targetDate = dateWon || todayStr;
    const finalContact = noPhone || !contactInfo.trim() ? 'NP' : cleanSpaces(contactInfo);

    // Duplicate check: same soul name on the same date
    const { data: existingDupes } = await supabase
      .from('souls_won')
      .select('id, soul_name, evangelist_name, evangelist_zone')
      .ilike('soul_name', cleanedSoulName)
      .eq('date_won', targetDate)
      .limit(1);

    if (existingDupes && existingDupes.length > 0) {
      const existing = existingDupes[0];
      const proceed = window.confirm(
        `"${existing.soul_name}" was already logged on ${targetDate} under ${existing.evangelist_name} (${existing.evangelist_zone}).\n\nDo you still want to save this as a separate record?`
      );
      if (!proceed) {
        setSaving(false);
        return;
      }
    }

    const payload = {
      soul_name: cleanedSoulName,
      gender,
      date_won: targetDate,
      conversion_status: conversionStatus,
      location_event: cleanSpaces(locationEvent) || null,
      event_name: cleanSpaces(eventName) || null,
      contact_info: finalContact,
      age_group: ageGroup || null,
      followup_status: followupStatus,
      evangelist_name: cleanedEvangelist,
      evangelist_zone: evangelistZone,
      service_event: cleanSpaces(serviceEvent) || 'Sunday Service',
      service_id: selectedServiceId || null,
      notes: notes.trim() || null,
    };

    const { error } = await supabase.from('souls_won').insert([payload]);
    setSaving(false);

    if (error) {
      alert(`Failed to save soul record: ${error.message}`);
      return;
    }

    onSuccess(cleanedSoulName, cleanedEvangelist);

    if (keepContextForNext) {
      setSoulName('');
      setGender('Male');
      setConversionStatus('New Convert');
      setContactInfo('');
      setNoPhone(false);
      setAgeGroup('');
      setFollowupStatus('Not Followed Up');
      setNotes('');
      setBatchCount((prev) => prev + 1);
      setLastSavedBanner(`Saved "${cleanedSoulName}" under ${cleanedEvangelist} (${evangelistZone})`);
      setTimeout(() => {
        soulInputRef.current?.focus();
      }, 50);
    } else {
      setSoulName('');
      setGender('Male');
      setConversionStatus('New Convert');
      setLocationEvent('');
      setContactInfo('');
      setNoPhone(false);
      setAgeGroup('');
      setFollowupStatus('Not Followed Up');
      setSelectedServiceId(defaultServiceId || '');
      setNotes('');
      onClose();
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 md:p-4 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-gray-200 overflow-hidden my-auto flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-[#3D0908] text-white px-6 py-4 flex justify-between items-center border-b-2 border-rfp-gold shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-white/10 p-2.5 rounded-xl border border-rfp-gold/40">
              <HeartHandshake className="w-5 h-5 text-rfp-gold" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold uppercase tracking-wider">
                Soul Winning Modal
              </h2>
              <p className="text-xs text-white/80">
                Evangelism &amp; Follow-Up Record • Mzuzu Branch
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {batchCount > 0 && (
              <span className="bg-rfp-gold text-rfp-gold-ink text-xs font-bold px-2.5 py-1 rounded-full uppercase">
                +{batchCount} Logged
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Soul Winning Modal"
              className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Batch Confirmation Banner */}
        {lastSavedBanner && (
          <div className="bg-[#3D0908]/5 border-b border-[#3D0908]/20 px-6 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#3D0908] shrink-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{lastSavedBanner} — Ready for next soul.</span>
          </div>
        )}

        {/* Scrollable Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveRecord(false);
          }}
          className="p-5 md:p-6 space-y-5 overflow-y-auto"
        >
          {/* SECTION 1: SOUL WON DETAILS */}
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#3D0908]">
              <UserPlus className="w-4 h-4" />
              <span>1. Soul Won Details</span>
            </div>

            {/* Name of Soul + Gender + Status */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Name of Soul <span className="text-rose-500">*</span>
                </label>
                <input
                  ref={soulInputRef}
                  type="text"
                  required
                  value={soulName}
                  onChange={(e) => setSoulName(e.target.value)}
                  placeholder="e.g. Isaac Phiri"
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Gender of Soul <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Male', 'Female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`py-2 rounded-lg text-xs font-semibold uppercase border transition-all ${
                        gender === g
                          ? 'bg-[#3D0908] text-white border-[#3D0908] shadow-sm'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Status <span className="text-rose-500">*</span>
                </label>
                <select
                  value={conversionStatus}
                  onChange={(e) => setConversionStatus(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Date Won + Location + Event */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-gray-500" />
                  Date Won <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={dateWon}
                  onChange={(e) => setDateWon(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gray-500" />
                  Location Where Soul Was Won
                </label>
                <input
                  type="text"
                  value={locationEvent}
                  onChange={(e) => setLocationEvent(e.target.value)}
                  placeholder="e.g. Chimaliro, Luwinga, MZUNI..."
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-gray-500" />
                  Event
                </label>
                <input
                  type="text"
                  list="soul-event-presets"
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="e.g. Global Soul Winning"
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
                <datalist id="soul-event-presets">
                  {EVENT_PRESETS.map((ev) => (
                    <option key={ev} value={ev} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Quick Mzuzu Location Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase text-gray-500 mr-1">
                Quick Areas:
              </span>
              {QUICK_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocationEvent(loc)}
                  className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                    locationEvent.trim().toLowerCase() === loc.toLowerCase()
                      ? 'bg-[#3D0908] text-white border-[#3D0908]'
                      : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>

            {/* Soul Won Contact + Age Group + Follow-Up Status */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold uppercase text-gray-700">
                    Soul Won Contact
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleNoPhone}
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md flex items-center gap-1 transition-colors ${
                      noPhone
                        ? 'bg-[#3D0908] text-white'
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    {noPhone ? <PhoneOff className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
                    {noPhone ? 'NP Active' : 'No Phone (NP)'}
                  </button>
                </div>
                <input
                  type="text"
                  disabled={noPhone}
                  value={noPhone ? 'NP' : contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="e.g. 0995 154 169"
                  className="w-full px-3 py-2 bg-white disabled:opacity-75 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Age Group
                </label>
                <select
                  value={ageGroup}
                  onChange={(e) => setAgeGroup(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                >
                  <option value="">-- Select --</option>
                  {AGE_GROUP_OPTIONS.map((ag) => (
                    <option key={ag} value={ag}>
                      {ag}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Follow-Up Status
                </label>
                <select
                  value={followupStatus}
                  onChange={(e) => setFollowupStatus(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                >
                  {FOLLOWUP_OPTIONS.map((fs) => (
                    <option key={fs} value={fs}>
                      {fs}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <hr className="border-gray-200" />

          {/* SECTION 2: EVANGELIST, SERVICE / EVENT & NOTES */}
          <div className="bg-[#3D0908]/5 border border-[#3D0908]/20 rounded-xl p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#3D0908]">
              <Award className="w-4 h-4" />
              <span>2. Evangelist &amp; Service Attribution</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Evangelist Name (Soul Winner) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  list="evangelist-members-list"
                  value={evangelistName}
                  onChange={(e) => handleEvangelistChange(e.target.value)}
                  placeholder="Type or pick member name..."
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
                <datalist id="evangelist-members-list">
                  {members.map((m) => (
                    <option key={m.id} value={m.full_name}>
                      {m.raw_category ? `${m.full_name} (${m.raw_category})` : m.full_name}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Evangelist Zone / Campus <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={evangelistZone}
                  onChange={(e) => setEvangelistZone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                >
                  {ZONE_OPTIONS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Service / Event <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  list="church-service-event-list"
                  value={serviceEvent}
                  onChange={(e) => setServiceEvent(e.target.value)}
                  placeholder="Midweek / Sunday / Conference..."
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                />
                <datalist id="church-service-event-list">
                  {SERVICE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1 flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-[#3D0908]" />
                  Link to Weekly Service (Optional)
                </label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => handleServiceLinkChange(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
                >
                  <option value="">-- Not Linked (General Outreach) --</option>
                  {availableServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.service_date.split('T')[0]} — {s.service_type}
                      {s.week_number ? ` (Week ${s.week_number})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-700 mb-1 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-gray-500" />
                Notes (Any other items noted)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Hostel room, landmark, prayer request, or best time for follow-up..."
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#3D0908]"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold uppercase bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
            >
              Close
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => saveRecord(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold uppercase bg-rfp-gold text-rfp-gold-ink hover:opacity-90 shadow-sm transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save & Add Next'}
            </button>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold uppercase bg-[#3D0908] text-white hover:opacity-95 shadow-md transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 text-rfp-gold" />
              {saving ? 'Saving...' : 'Save & Finish'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}