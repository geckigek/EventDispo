-- Vor- und Nachname getrennt. "fullName" bzw. "name" bleibt als zusammengesetzter Name erhalten.
ALTER TABLE "User" ADD COLUMN "firstName" TEXT NOT NULL DEFAULT '', ADD COLUMN "lastName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Volunteer" ADD COLUMN "firstName" TEXT NOT NULL DEFAULT '', ADD COLUMN "lastName" TEXT NOT NULL DEFAULT '';

-- Das letzte Wort wird zum Nachnamen, kleingeschriebene Zusätze wie „von“ oder „van der“ gehören dazu.
-- Gleiche Regel wie splitName() in src/lib/person-name.ts.
UPDATE "User" SET
  "lastName" = substring(regexp_replace(btrim("name"), '\s+', ' ', 'g') from '(?:^| )((?:(?:von|vom|van|zu|zum|zur|der|den|de|del|della|di|da|dos|la|le|ten|ter) )*[^ ]+)$'),
  "name" = regexp_replace(btrim("name"), '\s+', ' ', 'g')
WHERE btrim("name") <> '';
UPDATE "User" SET "firstName" = btrim(left("name", length("name") - length("lastName")));

UPDATE "Volunteer" SET
  "lastName" = substring(regexp_replace(btrim("fullName"), '\s+', ' ', 'g') from '(?:^| )((?:(?:von|vom|van|zu|zum|zur|der|den|de|del|della|di|da|dos|la|le|ten|ter) )*[^ ]+)$'),
  "fullName" = regexp_replace(btrim("fullName"), '\s+', ' ', 'g')
WHERE btrim("fullName") <> '';
UPDATE "Volunteer" SET "firstName" = btrim(left("fullName", length("fullName") - length("lastName")));
