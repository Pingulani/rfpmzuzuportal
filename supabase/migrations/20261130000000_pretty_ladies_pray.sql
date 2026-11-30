update public.conference_service_registrations
set service_key = 'pretty-ladies-pray'
where service_key = 'flamboyant-ladies-conference';

alter table public.conference_service_registrations
drop constraint conference_service_registrations_service_key_check;

alter table public.conference_service_registrations
add constraint conference_service_registrations_service_key_check
check (service_key in (
  'ministers-conference',
  'testimonies-birthings-service',
  'pretty-ladies-pray',
  'men-of-purpose-conference',
  'new-season-activation-service',
  'marriage-courtship-relationship-conference'
));
