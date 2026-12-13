import { supabase } from '../utils/supabase';
import { Member } from '../types';

export interface NewcomerRecord {
  id: string;
  full_name: string;
  dob: string | null;
  gender: string | null;
  residence: string | null;
  phone_number: string | null;
  email_address: string | null;
  occupation: string | null;
  heard_through: string | null;
  heard_details: string | null;
  facebook: string | null;
  twitter: string | null;
  whatsapp: string | null;
  visit_date: string | null;
  service: {
    service_date: string;
    service_type: string;
  } | null;
}

// 1. Search Function (Used by the search bar)
export async function searchMembers(query: string): Promise<Member[]> {
  if (!query || query.length < 2) return []; 
  
  const { data, error } = await supabase
    .from('members')
    .select('id, first_name, last_name, phone_number, member_status, raw_team, raw_category')
    .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%,phone_number.ilike.%${query}%`)
    .limit(5);

  if (error) {
    console.error('Error fetching members:', error);
    return [];
  }
  
  return data || [];
}

// 2. Registration Function (Used by the Newcomer Modal)
export async function registerNewcomer(firstName: string, lastName: string, phone: string, gender: string) {
  const { data, error } = await supabase
    .from('members')
    .insert([{
      first_name: firstName,
      last_name: lastName,
      phone_number: phone,
      gender: gender,
      member_status: 'Newcomer',
      progression_stage: 'First Timer'
    }])
    .select()
    .single();

  if (error) {
    console.error('Registration error:', error);
    return null;
  }
  
  return data;
}
export async function getNewcomers() {
  const { data, error } = await supabase
    .from('members')
    .select('id, first_name, last_name, phone_number, created_at, gender')
    .eq('member_status', 'Newcomer')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching newcomers:', error);
    return [];
  }

  return data || [];
}

export async function getNewcomerRecords(): Promise<NewcomerRecord[]> {
  const { data: newcomers, error: newcomerError } = await supabase
    .from('newcomers')
    .select(
      'id, full_name, dob, gender, residence, phone_number, email_address, occupation, heard_through, heard_details, facebook, twitter, whatsapp, visit_date, service_id'
    )
    .order('visit_date', { ascending: false });

  if (newcomerError) {
    throw new Error(`Could not load newcomer records: ${newcomerError.message}`);
  }

  if (!newcomers?.length) return [];

  const serviceIds = [...new Set(newcomers.flatMap((person) => person.service_id ? [person.service_id] : []))];
  const serviceById = new Map<string, { service_date: string; service_type: string }>();

  if (serviceIds.length > 0) {
    const { data: services, error: servicesError } = await supabase
      .from('services')
      .select('id, service_date, service_type')
      .in('id', serviceIds);

    if (servicesError) {
      throw new Error(`Could not load newcomer service details: ${servicesError.message}`);
    }

    for (const service of services || []) {
      serviceById.set(service.id, {
        service_date: service.service_date,
        service_type: service.service_type,
      });
    }
  }

  return newcomers.map((person) => ({
    id: person.id,
    full_name: person.full_name,
    dob: person.dob,
    gender: person.gender,
    residence: person.residence,
    phone_number: person.phone_number,
    email_address: person.email_address,
    occupation: person.occupation,
    heard_through: person.heard_through,
    heard_details: person.heard_details,
    facebook: person.facebook,
    twitter: person.twitter,
    whatsapp: person.whatsapp,
    visit_date: person.visit_date,
    service: person.service_id ? serviceById.get(person.service_id) || null : null,
  }));
}