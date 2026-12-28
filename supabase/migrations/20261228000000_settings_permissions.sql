-- Asporto and Moduli get their own permission.
--
-- Until now whoever managed the menu could also change the take-away slots and
-- limits, and whoever managed the floor could switch the modules on and off.
-- Two separate keys let a role have one without the other.
--
-- Granted to whoever could already open those pages, so nobody loses anything.
-- Matching on the capability rather than on role names keeps this correct for
-- renamed and custom roles. Adds only, and can run again.
update roles set permissions = permissions || 'manage_takeaway'::text
where 'manage_menu' = any (permissions) and not ('manage_takeaway' = any (permissions));
update roles set permissions = permissions || 'manage_modules'::text
where 'manage_floor' = any (permissions) and not ('manage_modules' = any (permissions));
