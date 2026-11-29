CREATE TABLE `lecture_deck_slides` (
	`lecture_id` varchar(26) NOT NULL,
	`deck_id` varchar(26) NOT NULL,
	`slide_index` int NOT NULL,
	CONSTRAINT `lecture_deck_slides_lecture_id_deck_id_pk` PRIMARY KEY(`lecture_id`,`deck_id`)
);
--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `deck_id` varchar(26);--> statement-breakpoint
ALTER TABLE `lecture_deck_slides` ADD CONSTRAINT `lecture_deck_slides_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lecture_deck_slides` ADD CONSTRAINT `lecture_deck_slides_deck_id_decks_id_fk` FOREIGN KEY (`deck_id`) REFERENCES `decks`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feedback_events` ADD CONSTRAINT `feedback_events_deck_id_decks_id_fk` FOREIGN KEY (`deck_id`) REFERENCES `decks`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `feedback_deck_slide_idx` ON `feedback_events` (`deck_id`,`slide_index`);--> statement-breakpoint
-- Older feedback: best guess is the deck the lecture shows now.
UPDATE `feedback_events` f JOIN `lectures` l ON l.`id` = f.`lecture_id` SET f.`deck_id` = l.`deck_id` WHERE f.`slide_index` IS NOT NULL;
