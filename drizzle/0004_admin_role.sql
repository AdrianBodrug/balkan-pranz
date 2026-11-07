-- The shared "administrator" login becomes the Administrator role (can manage accounting accounts).
UPDATE "users" SET "role" = 'admin' WHERE "username" = 'administrator' AND "role" = 'accounting';
