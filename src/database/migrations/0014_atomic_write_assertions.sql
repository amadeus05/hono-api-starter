CREATE TABLE `write_assertions` (
	`valid` integer NOT NULL,
	CONSTRAINT "studio_write_precondition" CHECK("write_assertions"."valid" = 1)
);
