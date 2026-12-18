'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, Download, FileText, LoaderCircle, Printer, Search, UserPlus, UsersRound, X } from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { getOrCreateService } from '../../services/attendanceService';
import { supabase } from '../../utils/supabase';

interface ConferenceMember {
  id: string;
  full_name: string;
  phone?: string | null;
  phone_number?: string | null;
  raw_category?: string;
  team?: string;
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

interface ConferenceServiceRecord {
  id: string;
  service_date: string;
  service_type: string;
  manual_headcount: number | null;
  souls_won: number | null;
}

type ConferenceReportType = 'summary' | 'attendees';
type ServiceMetricField = 'manual_headcount' | 'souls_won';

interface ConferenceRegistrationProps {
  members: ConferenceMember[];
  loadingMembers: boolean;
  onSundayAttendanceChange: (serviceId: string) => void;
}

const CONFERENCE_SERVICES = [
  { key: 'ministers-conference', name: 'Ministers Conference', day: 'Thursday, Dec 3', serviceDate: '2026-12-03', serviceType: 'Conference - Ministers Conference', time: '6:00 PM – 8:00 PM' },
  { key: 'testimonies-birthings-service', name: 'Testimonies Birthings Service', day: 'Friday, Dec 4', serviceDate: '2026-12-04', serviceType: 'Conference - Testimonies Birthings Service', time: '6:00 PM – 8:00 PM' },
  { key: 'pretty-ladies-pray', name: 'Glamorous Ladies Conference', day: 'Saturday, Dec 5', serviceDate: '2026-12-05', serviceType: 'Conference - Pretty Ladies Pray', time: '12:00 PM – 4:00 PM' },
  { key: 'men-of-purpose-conference', name: 'Men of Purpose Conference', day: 'Saturday, Dec 5', serviceDate: '2026-12-05', serviceType: 'Conference - Men of Purpose Conference', time: '12:30 PM – 4:30 PM' },
  { key: 'new-season-activation-service', name: 'New Season Activation Service', day: 'Sunday, Dec 6', serviceDate: '2026-12-06', serviceType: 'Sunday Service', time: '8:00 AM – 10:30 AM' },
  { key: 'marriage-courtship-relationship-conference', name: 'Marriage, Courtship and Singlehood Conference', day: 'Sunday, Dec 6', serviceDate: '2026-12-06', serviceType: 'Conference - Marriage, Courtship & Relationship Conference', time: '12:00 PM – 4:30 PM' },
] as const;

const SUNDAY_SERVICE_KEY = 'new-season-activation-service';
const SUNDAY_SERVICE_DATE = '2026-12-06';

export default function ConferenceRegistration({
  members,
  loadingMembers,
  onSundayAttendanceChange,
}: ConferenceRegistrationProps) {
  const [attendees, setAttendees] = useState<ConferenceAttendee[]>([]);
  const [registrations, setRegistrations] = useState<ConferenceServiceRegistration[]>([]);
  const [serviceRecords, setServiceRecords] = useState<ConferenceServiceRecord[]>([]);
  const selectedServiceKeyRef = useRef<string>(CONFERENCE_SERVICES[0].key);
  const [headcounts, setHeadcounts] = useState<Record<string, number>>({});
  const [headcountDraft, setHeadcountDraft] = useState('0');
  const [soulsWon, setSoulsWon] = useState<Record<string, number>>({});
  const [soulsWonDraft, setSoulsWonDraft] = useState('0');
  const [selectedServiceKey, setSelectedServiceKey] = useState<string>(CONFERENCE_SERVICES[0].key);
  const [reportType, setReportType] = useState<ConferenceReportType | null>(null);
  const [search, setSearch] = useState('');
  const [showAddBranchForm, setShowAddBranchForm] = useState(false);
  const [externalName, setExternalName] = useState('');
  const [externalBranch, setExternalBranch] = useState('');
  const [externalPhone, setExternalPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingHeadcount, setSavingHeadcount] = useState(false);
  const [savingSoulsWon, setSavingSoulsWon] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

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
          setErrorMessage(`Could not load conference attendees: ${attendeeError.message}`);
          setLoading(false);
        }
        return;
      }

      const { data: registrationData, error: registrationError } = await supabase
        .from('conference_service_registrations')
        .select('id, attendee_id, service_key, checked_in_at, synced_attendance');

      if (registrationError) {
        if (!cancelled) {
          setErrorMessage(`Could not load conference check-ins: ${registrationError.message}`);
          setLoading(false);
        }
        return;
      }

      const { data: serviceData, error: serviceError } = await supabase
        .from('services')
        .select('id, service_date, service_type, manual_headcount, souls_won')
        .in('service_date', [...new Set(CONFERENCE_SERVICES.map(service => service.serviceDate))]);

      if (serviceError) {
        if (!cancelled) {
          setErrorMessage(`Could not load conference headcounts: ${serviceError.message}`);
          setLoading(false);
        }
        return;
      }

      if (!cancelled) {
        setAttendees((attendeeData || []) as ConferenceAttendee[]);
        setRegistrations((registrationData || []) as ConferenceServiceRegistration[]);
        setServiceRecords((serviceData || []) as ConferenceServiceRecord[]);
        const headcountValues = Object.fromEntries(CONFERENCE_SERVICES.map(service => {
          const serviceRecord = serviceData?.find(record =>
            record.service_date === service.serviceDate && record.service_type === service.serviceType
          );
          return [service.key, Number(serviceRecord?.manual_headcount) || 0];
        }));
        const soulsWonValues = Object.fromEntries(CONFERENCE_SERVICES.map(service => {
          const serviceRecord = serviceData?.find(record =>
            record.service_date === service.serviceDate && record.service_type === service.serviceType
          );
          return [service.key, Number(serviceRecord?.souls_won) || 0];
        }));
        setHeadcounts(headcountValues);
        setSoulsWon(soulsWonValues);
        setHeadcountDraft(String(headcountValues[selectedServiceKeyRef.current] || 0));
        setSoulsWonDraft(String(soulsWonValues[selectedServiceKeyRef.current] || 0));
        setLoading(false);
      }
    };

    void loadRoster();
    return () => {
      cancelled = true;
    };
  }, [reloadVersion]);

  const selectedService = CONFERENCE_SERVICES.find(service => service.key === selectedServiceKey) || CONFERENCE_SERVICES[0];
  const serviceRegistrations = registrations.filter(registration => registration.service_key === selectedServiceKey);
  const checkedInCount = serviceRegistrations.filter(registration => registration.checked_in_at).length;
  const conferenceHeadcount = new Set(registrations.map(registration => registration.attendee_id)).size;
  const totalConferenceChecks = registrations.filter(registration => registration.checked_in_at).length;
  const manualHeadcount = headcounts[selectedServiceKey] || 0;
  const variance = manualHeadcount - checkedInCount;
  const selectedSoulsWon = soulsWon[selectedServiceKey] || 0;
  const query = search.trim().toLowerCase();

  const visibleMembers = useMemo(() => members.filter(member => {
    if (!query) return true;
    return `${member.full_name} ${member.phone || member.phone_number || ''} ${member.raw_category || ''} ${member.team || ''}`
      .toLowerCase()
      .includes(query);
  }), [members, query]);

  const visibleGuests = attendees.filter(attendee =>
    attendee.member_id === null
    && serviceRegistrations.some(registration => registration.attendee_id === attendee.id)
    && (!query || `${attendee.full_name} ${attendee.branch_name} ${attendee.phone_number || ''}`.toLowerCase().includes(query))
  );

  const checkedInMzuzuMembers = members
    .filter(member => {
      const attendee = attendees.find(item => item.member_id === member.id);
      return Boolean(attendee && serviceRegistrations.some(
        registration => registration.attendee_id === attendee.id && registration.checked_in_at,
      ));
    })
    .sort((first, second) => first.full_name.localeCompare(second.full_name));
  const checkedInOtherBranchAttendees = attendees
    .filter(attendee => attendee.member_id === null && serviceRegistrations.some(
      registration => registration.attendee_id === attendee.id && registration.checked_in_at,
    ))
    .sort((first, second) => first.full_name.localeCompare(second.full_name));

  const reloadRoster = () => setReloadVersion(version => version + 1);

  const saveServiceMetric = async (field: ServiceMetricField, value: number) => {
    const currentValue = field === 'manual_headcount' ? manualHeadcount : selectedSoulsWon;
    const isBusy = field === 'manual_headcount' ? savingHeadcount : savingSoulsWon;
    if (isBusy || value === currentValue) return;
    if (field === 'manual_headcount') setSavingHeadcount(true);
    else setSavingSoulsWon(true);
    setErrorMessage(null);

    try {
      let serviceRecord = serviceRecords.find(record =>
        record.service_date === selectedService.serviceDate && record.service_type === selectedService.serviceType
      );
      if (!serviceRecord) {
        const serviceId = await getOrCreateService(selectedService.serviceDate, selectedService.serviceType);
        if (!serviceId) {
          setErrorMessage(`Could not prepare ${selectedService.name} to save this value.`);
          return;
        }
        serviceRecord = {
          id: serviceId,
          service_date: selectedService.serviceDate,
          service_type: selectedService.serviceType,
          manual_headcount: null,
          souls_won: null,
        };
      }

      const { error } = await supabase
        .from('services')
        .update({ [field]: value })
        .eq('id', serviceRecord.id);

      if (error) {
        setErrorMessage(`Could not save ${selectedService.name} ${field === 'manual_headcount' ? 'headcount' : 'souls won'}: ${error.message}`);
        return;
      }

      if (field === 'manual_headcount') setHeadcounts(current => ({ ...current, [selectedServiceKey]: value }));
      else setSoulsWon(current => ({ ...current, [selectedServiceKey]: value }));
      setServiceRecords(current => [
        ...current.filter(record => record.id !== serviceRecord.id),
        { ...serviceRecord, [field]: value },
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(`Could not save ${selectedService.name} ${field === 'manual_headcount' ? 'headcount' : 'souls won'}: ${message}`);
    } finally {
      if (field === 'manual_headcount') setSavingHeadcount(false);
      else setSavingSoulsWon(false);
    }
  };

  const handleExportReportPng = async () => {
    if (reportType !== 'summary') return;
    setExporting(true);
    setReportError(null);
    try {
      await new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const element = document.getElementById(`conference-${reportType}-report`);
      if (!element) throw new Error('The report is not ready to export. Close it and open it again.');

      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        windowWidth: Math.max(document.documentElement.clientWidth, element.scrollWidth),
        windowHeight: Math.max(document.documentElement.clientHeight, element.scrollHeight),
        onclone: clonedDocument => {
          const clonedReport = clonedDocument.getElementById(`conference-${reportType}-report`);
          if (clonedReport) {
            clonedReport.style.width = `${element.scrollWidth}px`;
            clonedReport.style.maxHeight = 'none';
            clonedReport.style.overflow = 'visible';
          }
          clonedDocument.querySelectorAll<HTMLElement>('[data-conference-report-export-shell]').forEach(shell => {
            shell.style.maxHeight = 'none';
            shell.style.height = 'auto';
            shell.style.overflow = 'visible';
          });
        },
      });
      if (!canvas.width || !canvas.height) throw new Error('The report image was empty. Please try exporting again.');
      const link = document.createElement('a');
      link.download = `6_in_1_Conference_${selectedService.key}_${reportType}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setReportError(`Could not export the conference report: ${message}`);
    } finally {
      setExporting(false);
    }
  };

  const handlePrintAttendeeReport = () => {
    setReportError(null);
    try {
      const printWindow = window.open('', '_blank');
      if (!printWindow) throw new Error('Your browser blocked the report window. Allow pop-ups and try again.');
      printWindow.opener = null;

      const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] || character);

      const mzuzuRows = checkedInMzuzuMembers.length
        ? checkedInMzuzuMembers.map((member, index) => (
          `<tr><td>${index + 1}</td><td>${escapeHtml(member.full_name)}</td><td>${escapeHtml(member.phone || member.phone_number || 'Not provided')}</td></tr>`
        )).join('')
        : '<tr><td colspan="3" class="empty">No Mzuzu Branch members checked in.</td></tr>';
      const otherBranchRows = checkedInOtherBranchAttendees.length
        ? checkedInOtherBranchAttendees.map((attendee, index) => (
          `<tr><td>${index + 1}</td><td>${escapeHtml(attendee.full_name)}</td><td>${escapeHtml(attendee.branch_name)}</td><td>${escapeHtml(attendee.phone_number || 'Not provided')}</td></tr>`
        )).join('')
        : '<tr><td colspan="4" class="empty">No other-branch attendees checked in.</td></tr>';

      printWindow.document.open();
      printWindow.document.write(`<!doctype html>
        <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>6 in 1 Conference - ${escapeHtml(selectedService.name)} Attendees</title>
            <style>
              @page { size: A4 portrait; margin: 16mm; }
              * { box-sizing: border-box; }
              body { margin: 0; color: #1e293b; font: 12px Arial, sans-serif; }
              header { padding: 22px 24px; color: #fff; background: #3D0908; border-bottom: 5px solid #B98A3C; }
              header p { margin: 0; color: #e7dada; font-size: 10px; }
              h1 { margin: 8px 0; font-size: 22px; }
              h2 { margin: 0 0 6px; font-size: 16px; }
              main { padding-top: 20px; }
              section { margin: 0 0 24px; }
              .section-title { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
              .section-title h3 { margin: 0; color: #3D0908; font-size: 14px; text-transform: uppercase; }
              .section-title p { margin: 0; color: #64748b; font-size: 10px; }
              table { width: 100%; border-collapse: collapse; }
              thead { display: table-header-group; }
              tr { page-break-inside: avoid; }
              th { padding: 9px 10px; color: #fff; background: #3D0908; text-align: left; font-size: 10px; text-transform: uppercase; }
              td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
              th:first-child, td:first-child { width: 48px; }
              .empty { padding: 16px 10px; color: #64748b; text-align: center; }
              footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 10px; }
            </style>
          </head>
          <body>
            <header>
              <p>DECEMBER 3–6, 2026</p>
              <h1>6 in 1 Conference</h1>
              <h2>${escapeHtml(selectedService.name)}</h2>
              <p>${escapeHtml(selectedService.day)} · ${escapeHtml(selectedService.time)}</p>
            </header>
            <main>
              <section>
                <div class="section-title"><h3>Mzuzu Branch members</h3><p>Checked in: ${checkedInMzuzuMembers.length}</p></div>
                <table>
                  <thead><tr><th>No.</th><th>Attendee name</th><th>Contact</th></tr></thead>
                  <tbody>${mzuzuRows}</tbody>
                </table>
              </section>
              <section>
                <div class="section-title"><h3>Other branches</h3><p>Checked in: ${checkedInOtherBranchAttendees.length}</p></div>
                <table>
                  <thead><tr><th>No.</th><th>Attendee name</th><th>Branch</th><th>Contact</th></tr></thead>
                  <tbody>${otherBranchRows}</tbody>
                </table>
              </section>
            </main>
            <footer>Generated ${new Date().toLocaleDateString('en-GB')}</footer>
          </body>
        </html>`);
      printWindow.document.close();
      printWindow.focus();
      printWindow.setTimeout(() => printWindow.print(), 300);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setReportError(`Could not prepare the attendee PDF: ${message}`);
    }
  };

  const openReport = (type: ConferenceReportType) => {
    setReportError(null);
    setReportType(type);
  };

  const closeReport = () => {
    setReportType(null);
    setReportError(null);
  };

  const addOtherBranchAttendee = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data: attendee, error: attendeeError } = await supabase
      .from('conference_attendees')
      .insert([{
        member_id: null,
        full_name: externalName.trim(),
        branch_name: externalBranch.trim(),
        phone_number: externalPhone.trim() || null,
      }])
      .select('id')
      .single();

    if (attendeeError || !attendee) {
      setErrorMessage(`Could not add this attendee: ${attendeeError?.message || 'No attendee record was returned.'}`);
      setSaving(false);
      return;
    }

    const { error: registrationError } = await supabase
      .from('conference_service_registrations')
      .insert([{
        attendee_id: attendee.id,
        service_key: selectedServiceKey,
      }]);

    if (registrationError) {
      const { error: cleanupError } = await supabase
        .from('conference_attendees')
        .delete()
        .eq('id', attendee.id);

      setErrorMessage(cleanupError
        ? `Could not register this attendee (${registrationError.message}); cleanup also failed (${cleanupError.message}).`
        : `Could not register this attendee: ${registrationError.message}`);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(`${externalName.trim()} added to ${selectedService.name}.`);
    setExternalName('');
    setExternalBranch('');
    setExternalPhone('');
    setShowAddBranchForm(false);
    reloadRoster();
  };

  const getOrCreateMemberAttendee = async (member: ConferenceMember, currentAttendee: ConferenceAttendee | undefined) => {
    if (currentAttendee) return { attendee: currentAttendee, error: null };

    const { data: existingAttendee, error: lookupError } = await supabase
      .from('conference_attendees')
      .select('id, member_id, full_name, branch_name, phone_number')
      .eq('member_id', member.id)
      .maybeSingle();

    if (lookupError) return { attendee: null, error: lookupError.message };
    if (existingAttendee) return { attendee: existingAttendee as ConferenceAttendee, error: null };

    const { data: newAttendee, error: createError } = await supabase
      .from('conference_attendees')
      .insert([{
        member_id: member.id,
        full_name: member.full_name,
        branch_name: 'Mzuzu Branch',
        phone_number: member.phone || member.phone_number || null,
      }])
      .select('id, member_id, full_name, branch_name, phone_number')
      .single();

    if (createError || !newAttendee) {
      return { attendee: null, error: createError?.message || 'No attendee record was returned.' };
    }
    return { attendee: newAttendee as ConferenceAttendee, error: null };
  };

  const toggleMemberCheckIn = async (
    member: ConferenceMember,
    currentAttendee: ConferenceAttendee | undefined,
    currentRegistration: ConferenceServiceRegistration | undefined,
  ) => {
    if (saving) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const attendeeResult = await getOrCreateMemberAttendee(member, currentAttendee);
    if (attendeeResult.error || !attendeeResult.attendee) {
      setErrorMessage(`Could not prepare this Mzuzu member’s conference record: ${attendeeResult.error || 'Unknown error.'}`);
      setSaving(false);
      return;
    }
    const attendee = attendeeResult.attendee;

    let registration = currentRegistration;
    if (!registration) {
      const { data: existingRegistration, error: lookupError } = await supabase
        .from('conference_service_registrations')
        .select('id, attendee_id, service_key, checked_in_at, synced_attendance')
        .eq('attendee_id', attendee.id)
        .eq('service_key', selectedServiceKey)
        .maybeSingle();

      if (lookupError) {
        setErrorMessage(`Could not load this member’s service status: ${lookupError.message}`);
        setSaving(false);
        return;
      }
      registration = existingRegistration as ConferenceServiceRegistration | undefined;
    }

    const isCheckedIn = Boolean(registration?.checked_in_at);
    let sundayServiceId: string | null = null;
    let createdSundayAttendance = false;
    let removedSundayAttendance = false;

    if (!isCheckedIn && selectedServiceKey === SUNDAY_SERVICE_KEY) {
      sundayServiceId = await getOrCreateService(SUNDAY_SERVICE_DATE, 'Sunday Service');
      if (!sundayServiceId) {
        setErrorMessage('Could not prepare the Dec 6 Sunday service attendance record.');
        setSaving(false);
        return;
      }

      const { data: existingAttendance, error: lookupError } = await supabase
        .from('attendance')
        .select('member_id')
        .eq('member_id', member.id)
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
          .insert([{ member_id: member.id, service_id: sundayServiceId }]);

        if (attendanceError && attendanceError.code !== '23505') {
          setErrorMessage(`Could not sync this check-in to Sunday attendance: ${attendanceError.message}`);
          setSaving(false);
          return;
        }
        createdSundayAttendance = !attendanceError;
      }
    }

    if (isCheckedIn && registration?.synced_attendance) {
      sundayServiceId = await getOrCreateService(SUNDAY_SERVICE_DATE, 'Sunday Service');
      if (!sundayServiceId) {
        setErrorMessage('Could not prepare the Dec 6 Sunday service attendance record.');
        setSaving(false);
        return;
      }

      const { error: removeAttendanceError } = await supabase
        .from('attendance')
        .delete()
        .eq('member_id', member.id)
        .eq('service_id', sundayServiceId);

      if (removeAttendanceError) {
        setErrorMessage(`Could not remove the synced Sunday attendance: ${removeAttendanceError.message}`);
        setSaving(false);
        return;
      }
      removedSundayAttendance = true;
    }

    const registrationValues = {
      checked_in_at: isCheckedIn ? null : new Date().toISOString(),
      synced_attendance: createdSundayAttendance,
    };
    const registrationResult = registration
      ? await supabase
        .from('conference_service_registrations')
        .update(registrationValues)
        .eq('id', registration.id)
      : await supabase
        .from('conference_service_registrations')
        .insert([{
          attendee_id: attendee.id,
          service_key: selectedServiceKey,
          ...registrationValues,
        }]);

    if (registrationResult.error) {
      if (createdSundayAttendance && sundayServiceId) {
        const { error: rollbackError } = await supabase
          .from('attendance')
          .delete()
          .eq('member_id', member.id)
          .eq('service_id', sundayServiceId);
        if (rollbackError) {
          setErrorMessage(`Could not save this check-in (${registrationResult.error.message}) or roll back Sunday attendance (${rollbackError.message}).`);
          setSaving(false);
          return;
        }
      }
      if (removedSundayAttendance && sundayServiceId) {
        const { error: rollbackError } = await supabase
          .from('attendance')
          .insert([{ member_id: member.id, service_id: sundayServiceId }]);
        if (rollbackError && rollbackError.code !== '23505') {
          setErrorMessage(`Could not save this check-in (${registrationResult.error.message}) or restore Sunday attendance (${rollbackError.message}).`);
          setSaving(false);
          return;
        }
      }
      setErrorMessage(`Could not update conference check-in: ${registrationResult.error.message}`);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(`${member.full_name} ${isCheckedIn ? 'removed from' : 'checked in to'} ${selectedService.name}.`);
    reloadRoster();
    if (selectedServiceKey === SUNDAY_SERVICE_KEY && sundayServiceId) {
      onSundayAttendanceChange(sundayServiceId);
    }
  };

  const toggleGuestCheckIn = async (
    attendee: ConferenceAttendee,
    registration: ConferenceServiceRegistration,
  ) => {
    if (saving) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from('conference_service_registrations')
      .update({
        checked_in_at: registration.checked_in_at ? null : new Date().toISOString(),
        synced_attendance: false,
      })
      .eq('id', registration.id);

    setSaving(false);
    if (error) {
      setErrorMessage(`Could not update ${attendee.full_name}’s check-in: ${error.message}`);
      return;
    }

    setSuccessMessage(`${attendee.full_name} ${registration.checked_in_at ? 'removed from' : 'checked in to'} ${selectedService.name}.`);
    reloadRoster();
  };

  return (
    <div id="conference-export-container" className="w-full max-w-6xl space-y-5">
      <section className="rounded-2xl bg-[#3D0908] p-5 text-white shadow-lg md:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">December 3–6, 2026</p>
        <h2 className="mt-1 text-xl font-black sm:text-2xl">6 in 1 Conference</h2>
        <p className="mt-2 max-w-3xl text-sm text-white/80">
          Open a service to see the Mzuzu Branch member list and check people in. Add visitors from other branches to the selected service.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/15 bg-black/10 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">Unique registered attendees</p>
            <p className="mt-1 text-2xl font-black">{conferenceHeadcount}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/10 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">Total check-ins across services</p>
            <p className="mt-1 text-2xl font-black">{totalConferenceChecks}</p>
          </div>
        </div>
        <div className="mt-6 border-t border-white/15 pt-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-[0.14em] text-white">Conference services</h3>
              <p className="mt-1 text-[11px] text-white/65">Select a service to manage its registrations and attendance.</p>
            </div>
            <span className="text-[10px] font-bold text-white/60">6 SERVICES</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CONFERENCE_SERVICES.map(service => {
            const present = registrations.filter(item => item.service_key === service.key && item.checked_in_at).length;
            const isSelected = selectedServiceKey === service.key;
            return (
              <button
                type="button"
                key={service.key}
                disabled={loading}
                onClick={() => {
                  setSelectedServiceKey(service.key);
                  selectedServiceKeyRef.current = service.key;
                  setHeadcountDraft(String(headcounts[service.key] || 0));
                  setSoulsWonDraft(String(soulsWon[service.key] || 0));
                  setSearch('');
                  setShowAddBranchForm(false);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                aria-pressed={isSelected}
                className={`group relative flex min-h-36 flex-col justify-between overflow-hidden rounded-xl border bg-white p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rfp-gold focus-visible:ring-offset-2 focus-visible:ring-offset-[#3D0908] disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? 'border-rfp-gold ring-2 ring-rfp-gold/40'
                    : 'border-slate-200 hover:border-[#3D0908]/40'
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className={`inline-flex rounded-md px-2 py-1 text-[9px] font-black uppercase tracking-[0.1em] ${
                    isSelected ? 'bg-[#3D0908] text-white' : 'bg-[#3D0908]/5 text-[#3D0908]'
                  }`}>
                    {service.day.split(',')[0]}
                  </span>
                  {isSelected && <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-[#3D0908]" />}
                </span>
                <span className="mt-3 block text-sm font-black leading-snug text-slate-900">{service.name}</span>
                <span className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                      <CalendarDays aria-hidden="true" className="h-3 w-3 shrink-0 text-[#3D0908]" />
                      {service.day.split(', ')[1]}
                    </span>
                    <span className="mt-1 block text-[10px] font-semibold text-slate-500">{service.time}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#3D0908]/5 px-2.5 py-1.5 text-[10px] font-bold text-[#3D0908]">
                    <UsersRound aria-hidden="true" className="h-3 w-3" />
                    {present}
                  </span>
                </span>
              </button>
            );
          })}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#3D0908]">
              <CalendarDays className="h-4 w-4" />
              <span className="text-[10px] font-bold uppercase tracking-wider">{selectedService.day}</span>
            </div>
            <h3 className="mt-1 text-lg font-black text-slate-900">{selectedService.name}</h3>
            <p className="mt-1 text-xs text-slate-500">{selectedService.time} · {loadingMembers ? 'Loading Mzuzu members…' : `${members.length} Mzuzu members`}</p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <label className="flex min-h-12 min-w-0 items-center justify-between gap-2 rounded-lg bg-[#3D0908]/5 px-3 py-2 text-xs font-bold text-[#3D0908]">
                Headcount
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={headcountDraft}
                  onChange={event => setHeadcountDraft(event.target.value)}
                  onBlur={() => {
                    const value = Math.max(0, Number.parseInt(headcountDraft, 10) || 0);
                    setHeadcountDraft(String(value));
                    void saveServiceMetric('manual_headcount', value);
                  }}
                  disabled={savingHeadcount}
                  aria-label={`${selectedService.name} headcount`}
                  className="min-h-11 w-16 shrink-0 rounded-md border border-[#3D0908]/20 bg-white px-2 py-1 text-sm font-black text-[#3D0908] outline-none focus:border-[#3D0908] disabled:opacity-60 sm:w-20"
                />
              </label>
              <label className="flex min-h-12 min-w-0 items-center justify-between gap-2 rounded-lg bg-[#3D0908]/5 px-3 py-2 text-xs font-bold text-[#3D0908]">
                Souls won
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={soulsWonDraft}
                  onChange={event => setSoulsWonDraft(event.target.value)}
                  onBlur={() => {
                    const value = Math.max(0, Number.parseInt(soulsWonDraft, 10) || 0);
                    setSoulsWonDraft(String(value));
                    void saveServiceMetric('souls_won', value);
                  }}
                  disabled={savingSoulsWon}
                  aria-label={`${selectedService.name} souls won`}
                  className="min-h-11 w-16 shrink-0 rounded-md border border-[#3D0908]/20 bg-white px-2 py-1 text-sm font-black text-[#3D0908] outline-none focus:border-[#3D0908] disabled:opacity-60 sm:w-20"
                />
              </label>
              <div className="col-span-2 rounded-lg bg-[#3D0908]/5 px-3 py-2 text-center text-xs font-bold text-[#3D0908] sm:col-span-1">
                Checked in: {checkedInCount}
              </div>
            </div>
            <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <button
                type="button"
                onClick={() => openReport('summary')}
                disabled={loading || loadingMembers || savingHeadcount || savingSoulsWon}
                data-html2canvas-ignore="true"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#3D0908]/20 px-3 py-2.5 text-xs font-black text-[#3D0908] hover:bg-[#3D0908]/5 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <FileText className="h-4 w-4" />
                View check-in summary
              </button>
              <button
                type="button"
                onClick={() => openReport('attendees')}
                disabled={loading || loadingMembers || savingHeadcount || savingSoulsWon}
                data-html2canvas-ignore="true"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#3D0908]/20 px-3 py-2.5 text-xs font-black text-[#3D0908] hover:bg-[#3D0908]/5 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <UsersRound className="h-4 w-4" />
                View attendance names
              </button>
              <button
                type="button"
                onClick={() => setShowAddBranchForm(open => !open)}
                data-html2canvas-ignore="true"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#3D0908] px-3 py-2.5 text-xs font-black text-white hover:bg-black sm:w-auto"
              >
                {showAddBranchForm ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {showAddBranchForm ? 'Cancel' : 'Add member from another branch'}
              </button>
            </div>
          </div>
        </div>

        {selectedServiceKey === SUNDAY_SERVICE_KEY && (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] leading-relaxed text-emerald-900">
            Checking in a Mzuzu Branch member here also marks them present for the Dec 6 Sunday Service. Other-branch attendees stay separate.
          </p>
        )}

        {showAddBranchForm && (
          <form onSubmit={addOtherBranchAttendee} data-html2canvas-ignore="true" className="mt-4 grid gap-3 rounded-xl border border-[#3D0908]/15 bg-[#3D0908]/[0.03] p-4 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-700">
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
            <div className="sm:col-span-3">
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#3D0908] px-4 py-2.5 text-xs font-black text-white hover:bg-black disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                {saving ? 'Adding…' : `Add to ${selectedService.name}`}
              </button>
            </div>
          </form>
        )}

        {errorMessage && <p role="alert" data-html2canvas-ignore="true" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">{errorMessage}</p>}
        {successMessage && <p role="status" data-html2canvas-ignore="true" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">{successMessage}</p>}

        <div data-html2canvas-ignore="true" className="mb-3 mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
            Mzuzu members and {visibleGuests.length} other-branch {visibleGuests.length === 1 ? 'attendee' : 'attendees'}
          </h4>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search name or phone…"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-[#3D0908]"
            />
          </div>
        </div>

        <div id="conference-roster-scroll" className="max-h-[65vh] overflow-y-auto rounded-xl border border-slate-200">
          {loading || loadingMembers ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Loading service attendance…
            </div>
          ) : (
            <>
            <div className="divide-y divide-slate-100 sm:hidden">
              {visibleMembers.map(member => {
                const attendee = attendees.find(item => item.member_id === member.id);
                const registration = attendee
                  ? serviceRegistrations.find(item => item.attendee_id === attendee.id)
                  : undefined;
                const checkedIn = Boolean(registration?.checked_in_at);
                return (
                  <article key={member.id} className={`p-3 ${checkedIn ? 'bg-[#3D0908]/5' : 'bg-white'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-bold text-slate-900">{member.full_name}</p>
                        <p className="mt-1 text-xs text-slate-600">Mzuzu Branch · {member.phone || member.phone_number || 'N/A'}</p>
                      </div>
                      {checkedIn && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#3D0908]" aria-label="Checked in" />}
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleMemberCheckIn(member, attendee, registration)}
                      disabled={saving}
                      data-html2canvas-ignore="true"
                      className={`mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-black uppercase tracking-wide disabled:opacity-60 ${
                        checkedIn ? 'bg-[#3D0908] text-white hover:bg-black' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                      }`}
                    >
                      {checkedIn ? <CheckCircle2 className="h-4 w-4" /> : null}
                      {checkedIn ? 'Checked in' : 'Check in'}
                    </button>
                  </article>
                );
              })}
              {visibleGuests.map(attendee => {
                const registration = serviceRegistrations.find(item => item.attendee_id === attendee.id);
                if (!registration) return null;
                const checkedIn = Boolean(registration.checked_in_at);
                return (
                  <article key={attendee.id} className={`p-3 ${checkedIn ? 'bg-[#3D0908]/5' : 'bg-white'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-bold text-slate-900">{attendee.full_name}</p>
                        <p className="mt-1 text-xs text-slate-600">{attendee.branch_name} · {attendee.phone_number || 'N/A'}</p>
                      </div>
                      {checkedIn && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#3D0908]" aria-label="Checked in" />}
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleGuestCheckIn(attendee, registration)}
                      disabled={saving}
                      data-html2canvas-ignore="true"
                      className={`mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-black uppercase tracking-wide disabled:opacity-60 ${
                        checkedIn ? 'bg-[#3D0908] text-white hover:bg-black' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                      }`}
                    >
                      {checkedIn ? <CheckCircle2 className="h-4 w-4" /> : null}
                      {checkedIn ? 'Checked in' : 'Check in'}
                    </button>
                  </article>
                );
              })}
              {visibleMembers.length === 0 && visibleGuests.length === 0 && (
                <p className="px-4 py-10 text-center text-sm text-slate-500">No attendees match this search.</p>
              )}
            </div>

            <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[650px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#3D0908] text-[10px] font-black uppercase tracking-wider text-white">
                <tr>
                  <th className="px-4 py-3">Full name</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-center">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {visibleMembers.map(member => {
                  const attendee = attendees.find(item => item.member_id === member.id);
                  const registration = attendee
                    ? serviceRegistrations.find(item => item.attendee_id === attendee.id)
                    : undefined;
                  const checkedIn = Boolean(registration?.checked_in_at);
                  return (
                    <tr key={member.id} className={checkedIn ? 'bg-[#3D0908]/5' : 'hover:bg-slate-50'}>
                      <td className="px-4 py-3 font-bold text-slate-900">{member.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">Mzuzu Branch</td>
                      <td className="px-4 py-3 text-slate-600">{member.phone || member.phone_number || 'N/A'}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => void toggleMemberCheckIn(member, attendee, registration)}
                          disabled={saving}
                          data-html2canvas-ignore="true"
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:opacity-60 ${
                            checkedIn ? 'bg-[#3D0908] text-white hover:bg-black' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          {checkedIn ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                          {checkedIn ? 'Checked in' : 'Check in'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {visibleGuests.map(attendee => {
                  const registration = serviceRegistrations.find(item => item.attendee_id === attendee.id);
                  if (!registration) return null;
                  const checkedIn = Boolean(registration.checked_in_at);
                  return (
                    <tr key={attendee.id} className={checkedIn ? 'bg-[#3D0908]/5' : 'hover:bg-slate-50'}>
                      <td className="px-4 py-3 font-bold text-slate-900">{attendee.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">{attendee.branch_name}</td>
                      <td className="px-4 py-3 text-slate-600">{attendee.phone_number || 'N/A'}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => void toggleGuestCheckIn(attendee, registration)}
                          disabled={saving}
                          data-html2canvas-ignore="true"
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:opacity-60 ${
                            checkedIn ? 'bg-[#3D0908] text-white hover:bg-black' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          {checkedIn ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                          {checkedIn ? 'Checked in' : 'Check in'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {visibleMembers.length === 0 && visibleGuests.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">No attendees match this search.</td></tr>
                )}
              </tbody>
            </table>
            </div>
            </>
          )}
        </div>
      </section>

      {reportType && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="conference-report-title">
          <div data-conference-report-export-shell className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#3D0908]">6 in 1 Conference · {selectedService.day}</p>
                <h3 id="conference-report-title" className="mt-1 text-base font-black text-slate-900">
                  {reportType === 'summary' ? 'Check-in and headcount report' : 'Attendee names report'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeReport}
                aria-label="Close report"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div data-conference-report-export-shell className="overflow-auto p-3 sm:p-6">
              <article
                id={`conference-${reportType}-report`}
                className="mx-auto w-full max-w-3xl bg-white p-5 text-slate-900 sm:p-8"
              >
                <header className="border-b-4 border-[#B98A3C] bg-[#3D0908] px-5 py-5 text-white sm:px-7">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/70">December 3–6, 2026</p>
                  <h1 className="mt-2 text-xl font-black sm:text-2xl">6 in 1 Conference</h1>
                  <h2 className="mt-2 text-base font-bold">{selectedService.name}</h2>
                  <p className="mt-1 text-xs text-white/75">{selectedService.day} · {selectedService.time}</p>
                </header>

                {reportType === 'summary' ? (
                  <section className="py-6">
                    <h3 className="text-sm font-black uppercase tracking-wider text-[#3D0908]">Service attendance summary</h3>
                    <p className="mt-1 text-xs text-slate-500">Attendance recorded for this service only.</p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">People checked in</p>
                        <p className="mt-2 text-3xl font-black text-[#3D0908]">{checkedInCount}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Headcount</p>
                        <p className="mt-2 text-3xl font-black text-[#3D0908]">{manualHeadcount}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">VAR</p>
                        <p className="mt-2 text-3xl font-black text-[#3D0908]">{variance}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Souls won</p>
                        <p className="mt-2 text-3xl font-black text-[#3D0908]">{selectedSoulsWon}</p>
                      </div>
                    </div>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <p className="rounded-lg bg-[#3D0908]/5 px-4 py-3 text-xs font-semibold text-slate-700">
                        Mzuzu Branch check-ins <span className="float-right font-black text-[#3D0908]">{checkedInMzuzuMembers.length}</span>
                      </p>
                      <p className="rounded-lg bg-[#3D0908]/5 px-4 py-3 text-xs font-semibold text-slate-700">
                        Other-branch check-ins <span className="float-right font-black text-[#3D0908]">{checkedInOtherBranchAttendees.length}</span>
                      </p>
                    </div>
                  </section>
                ) : (
                  <section className="space-y-6 py-6">
                    <div>
                      <div className="mb-3 flex items-end justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-black uppercase tracking-wider text-[#3D0908]">Mzuzu Branch members</h3>
                          <p className="mt-1 text-xs text-slate-500">Checked in: {checkedInMzuzuMembers.length}</p>
                        </div>
                      </div>
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="bg-[#3D0908] text-[10px] uppercase tracking-wider text-white">
                            <th className="w-16 px-3 py-2.5">No.</th>
                            <th className="px-3 py-2.5">Attendee name</th>
                            <th className="px-3 py-2.5">Contact</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {checkedInMzuzuMembers.map((member, index) => (
                            <tr key={member.id}>
                              <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                              <td className="px-3 py-2.5 font-semibold text-slate-800">{member.full_name}</td>
                              <td className="px-3 py-2.5 text-slate-600">{member.phone || member.phone_number || 'Not provided'}</td>
                            </tr>
                          ))}
                          {checkedInMzuzuMembers.length === 0 && (
                            <tr><td colSpan={3} className="px-3 py-5 text-center text-slate-500">No Mzuzu Branch members checked in.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div>
                      <div className="mb-3">
                        <h3 className="text-sm font-black uppercase tracking-wider text-[#3D0908]">Other branches</h3>
                        <p className="mt-1 text-xs text-slate-500">Checked in: {checkedInOtherBranchAttendees.length}</p>
                      </div>
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="bg-[#3D0908] text-[10px] uppercase tracking-wider text-white">
                            <th className="w-16 px-3 py-2.5">No.</th>
                            <th className="px-3 py-2.5">Attendee name</th>
                            <th className="px-3 py-2.5">Branch</th>
                            <th className="px-3 py-2.5">Contact</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {checkedInOtherBranchAttendees.map((attendee, index) => (
                            <tr key={attendee.id}>
                              <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                              <td className="px-3 py-2.5 font-semibold text-slate-800">{attendee.full_name}</td>
                              <td className="px-3 py-2.5 text-slate-600">{attendee.branch_name}</td>
                              <td className="px-3 py-2.5 text-slate-600">{attendee.phone_number || 'Not provided'}</td>
                            </tr>
                          ))}
                          {checkedInOtherBranchAttendees.length === 0 && (
                            <tr><td colSpan={4} className="px-3 py-5 text-center text-slate-500">No other-branch attendees checked in.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                <footer className="border-t border-slate-200 pt-3 text-[10px] text-slate-500">
                  Generated {new Date().toLocaleDateString('en-GB')}
                </footer>
              </article>
            </div>

            {reportError && <p role="alert" className="mx-4 mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 sm:mx-6">{reportError}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-6">
              <button type="button" onClick={closeReport} className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  if (reportType === 'attendees') handlePrintAttendeeReport();
                  else void handleExportReportPng();
                }}
                disabled={exporting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#3D0908] px-4 py-2.5 text-xs font-black text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
              >
                {reportType === 'attendees'
                  ? <Printer className="h-4 w-4" />
                  : exporting
                    ? <LoaderCircle className="h-4 w-4 animate-spin" />
                    : <Download className="h-4 w-4" />}
                {reportType === 'attendees'
                  ? 'Print / Save PDF'
                  : exporting
                    ? 'Exporting…'
                    : 'Export PNG'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
