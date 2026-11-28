CREATE TABLE `course_ignored_terms` (
	`id` varchar(26) NOT NULL,
	`course_id` varchar(26) NOT NULL,
	`term` varchar(300) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `course_ignored_terms_id` PRIMARY KEY(`id`),
	CONSTRAINT `course_ignored_terms_unique` UNIQUE(`course_id`,`term`)
);
--> statement-breakpoint
ALTER TABLE `decks` MODIFY COLUMN `proofread_status` enum('unchecked','pending','ready','no_text','failed','disabled') NOT NULL DEFAULT 'unchecked';--> statement-breakpoint
ALTER TABLE `deck_issues` ADD `ignored_scope` enum('deck','course');--> statement-breakpoint
ALTER TABLE `decks` ADD `topic_revision` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `decks` ADD `used_at` datetime(3);--> statement-breakpoint
ALTER TABLE `course_ignored_terms` ADD CONSTRAINT `course_ignored_terms_course_id_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Decks from before proofreading (or uploaded without AI) can be checked now.
UPDATE `decks` SET `proofread_status` = 'unchecked' WHERE `proofread_status` = 'disabled';--> statement-breakpoint
-- Decks shown in any lecture so far are used.
UPDATE `decks` d SET `used_at` = (SELECT MIN(l.`started_at`) FROM `lectures` l WHERE l.`deck_id` = d.`id`) WHERE EXISTS (SELECT 1 FROM `lectures` l WHERE l.`deck_id` = d.`id`);--> statement-breakpoint
UPDATE `deck_issues` SET `ignored_scope` = 'deck' WHERE `ignored_at` IS NOT NULL;