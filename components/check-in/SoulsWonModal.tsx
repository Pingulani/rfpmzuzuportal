'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '../../utils/supabase';
import type { SoulWonRecord } from './SoulsWonDashboard';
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
  editingSoul?: SoulWonRecord | null;
}

const ZONE_OPTIONS = [
  {
    label: 'ZONES',
    options: ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4'],
  },
  {
    label: 'CAMPUSES',
    options: ['MCA', 'Mzuzu Technical', 'MIT', 'MZUNI', 'UNILIA', 'MIJ', 'Exploits'],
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

export default function SoulsWonModal({
  isOpen,
  onClose,
  onSuccess,
  defaultDate,
  defaultServiceId,
  editingSoul = null,
}: SoulsWonModalProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const isEditMode = Boolean(editingSoul?.id);

  // Soul Details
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

  // Evangelist & Service Context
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

  useEffect(() => {
    if (!isOpen) return;
    setBatchCount(0);
    setLastSavedBanner(null);

    if (editingSoul) {
      setSoulName(editingSoul.soul_name || '');
      setGender(
        editingSoul.gender?.toLowerCase().startsWith('f') ? 'Female' : 'Male'
      );
      setDateWon(editingSoul.date_won || defaultDate || todayStr);
      setConversionStatus(editingSoul.conversion_status || 'New Convert');
      setLocationEvent(editingSoul.location_event || '');
      setEventName(editingSoul.event_name || editingSoul.service_event || 'Global Soul Winning');
      const rawContact = (editingSoul.contact_info || '').trim();
      const isNp = !rawContact || rawContact.toUpperCase() === 'NP';
      setNoPhone(isNp);
      setContactInfo(isNp ? 'NP' : rawContact);
      setAgeGroup(editingSoul.age_group || '');
      setFollowupStatus(editingSoul.followup_status || 'Not Followed Up');
      setEvangelistName(editingSoul.evangelist_name || '');
      setEvangelistZone(editingSoul.evangelist_zone || 'Zone 1');
      setServiceEvent(editingSoul.service_event || 'Sunday Service');
      setSelectedServiceId(editingSoul.service_id || '');
      setNotes(editingSoul.notes || '');
    } else {
      setSoulName('');
      setGender('Male');
      setDateWon(defaultDate || todayStr);
      setConversionStatus('New Convert');
      setLocationEvent('');
      setEventName('Global Soul Winning');
      setContactInfo('');
      setNoPhone(false);
      setAgeGroup('');
      setFollowupStatus('Not Followed Up');
      setEvangelistName('');
      setEvangelistZone('Zone 1');
      setServiceEvent('Sunday Service');
      setSelectedServiceId(defaultServiceId || '');
      setNotes('');
    }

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
          .limit(40),
      ]);

      if (!membersRes.error && membersRes.data) {
        const formatted: MemberOption[] = membersRes.data
          .map((m: Record<string, unknown>) => ({
            id: String(m.id),
            full_name: `${String(m.first_name || '')} ${String(m.last_name || '')}`.trim(),
            raw_category: m.raw_category ? String(m.raw_category) : '',
          }))
          .filter((m) => m.full_name.length > 0);
        setMembers(formatted);
      }

      if (!servicesRes.error && servicesRes.data) {
        setAvailableServices(servicesRes.data as ServiceOption[]);
      }
    };

    fetchLookups();
  }, [isOpen, defaultDate, defaultServiceId, editingSoul, todayStr]);

  // Auto-fill Evangelist Zone when an existing member is selected
  const handleEvangelistChange = (val: string) => {
    setEvangelistName(val);
    const matched = members.find(
      (m) => m.full_name.trim().toLowerCase() === val.trim().toLowerCase()
    );
    if (matched?.raw_category) {
      const cat = matched.raw_category.trim();
      const matchedZone = ZONE_OPTIONS.flatMap((g) => g.options).find(
        (opt) => opt.toLowerCase() === cat.toLowerCase()
      );
      if (matchedZone) {
        setEvangelistZone(matchedZone);
      }
    }
  };

  // Sync Date Won & Service/Event when linked to a specific weekly service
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

  const resolveServiceIdForSave = () => {
    if (selectedServiceId) return selectedServiceId;
    const cleanDate = (dateWon || todayStr).split('T')[0];
    const normalizedType = serviceEvent.trim().toLowerCase();
    const matchedByDateAndType = availableServices.find(
      (s) =>
        s.service_date.split('T')[0] === cleanDate &&
        s.service_type.trim().toLowerCase() === normalizedType
    );
    if (matchedByDateAndType) return matchedByDateAndType.id;

    const matchedByDateOnly = availableServices.find(
      (s) => s.service_date.split('T')[0] === cleanDate
    );
    return matchedByDateOnly ? matchedByDateOnly.id : null;
  };

  const saveRecord = async (keepContextForNext: boolean) => {
    if (!soulName.trim()) {
      alert('Please enter the Name of the Soul.');
      return;
    }
    if (!evangelistName.trim()) {
      alert('Please enter the Evangelist Name (person who won the soul).');
      return;
    }

    setSaving(true);
    setLastSavedBanner(null);

    const finalContact = noPhone || !contactInfo.trim() ? 'NP' : contactInfo.trim();
    const resolvedServiceId = resolveServiceIdForSave();

    const payload = {
      soul_name: soulName.trim(),
      gender,
      date_won: dateWon || todayStr,
      conversion_status: conversionStatus,
      location_event: locationEvent.trim() || null,
      event_name: eventName.trim() || null,
      contact_info: finalContact,
      age_group: ageGroup || null,
      followup_status: followupStatus,
      evangelist_name: evangelistName.trim(),
      evangelist_zone: evangelistZone,
      service_event: serviceEvent,
      service_id: resolvedServiceId,
      notes: notes.trim() || null,
    };

    const { error } = isEditMode && editingSoul
      ? await supabase.from('souls_won').update(payload).eq('id', editingSoul.id)
      : await supabase.from('souls_won').insert([payload]);

    setSaving(false);

    if (error) {
      alert(`Failed to save soul record: ${error.message}`);
      return;
    }

    const savedName = soulName.trim();
    const savedEvang = evangelistName.trim();
    onSuccess(savedName, savedEvang);

    if (keepContextForNext && !isEditMode) {
      setSoulName('');
      setGender('Male');
      setConversionStatus('New Convert');
      setContactInfo('');
      setNoPhone(false);
      setAgeGroup('');
      setFollowupStatus('Not Followed Up');
      setNotes('');
      setBatchCount((prev) => prev + 1);
      setLastSavedBanner(`Saved "${savedName}" under ${savedEvang} (${evangelistZone})`);
    } else {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 md:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-gray-200 overflow-hidden my-auto flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-[#3D0908] text-white px-6 py-4 flex justify-between items-center border-b-2 border-rfp-gold shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-white/10 p-2.5 rounded-xl border border-rfp-gold/40">
              <HeartHandshake className="w-5 h-5 text-rfp-gold" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold uppercase tracking-wider">
                {isEditMode ? 'Edit Soul Record' : 'Soul Winning Modal'}
              </h2>
              <p className="text-xs text-white/80">
                Evangelism &amp; Follow-Up Record • Mzuzu Branch
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isEditMode && batchCount > 0 && (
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

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <label className="block text-xs font-semibold uppercase text-gray-700 mb-1">
                  Name of Soul <span className="text-rose-500">*</span>
                </label>
                <input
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
                  <option value="">-- Auto-match by Date or Outreach --</option>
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

            {!isEditMode && (
              <button
                type="button"
                disabled={saving}
                onClick={() => saveRecord(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold uppercase bg-rfp-gold text-rfp-gold-ink hover:opacity-90 shadow-sm transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <PlusCircle className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save & Add Next'}
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold uppercase bg-[#3D0908] text-white hover:opacity-95 shadow-md transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 text-rfp-gold" />
              {saving ? 'Saving...' : isEditMode ? 'Update Record' : 'Save & Finish'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}