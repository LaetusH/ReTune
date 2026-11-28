CREATE TABLE `deck_issues` (
	`id` varchar(26) NOT NULL,
	`deck_id` varchar(26) NOT NULL,
	`slide_index` int NOT NULL,
	`kind` enum('typo','content') NOT NULL,
	`excerpt` varchar(300) NOT NULL,
	`suggestion` varchar(300),
	`explanation` varchar(300),
	`ignored_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `deck_issues_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `decks` ADD `proofread_status` enum('pending','ready','no_text','failed','disabled') DEFAULT 'disabled' NOT NULL;--> statement-breakpoint
ALTER TABLE `decks` ADD `proofread_run` varchar(26);--> statement-breakpoint
ALTER TABLE `decks` ADD `proofread_typos` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `decks` ADD `proofread_content` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `decks` ADD `revision` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `deck_issues` ADD CONSTRAINT `deck_issues_deck_id_decks_id_fk` FOREIGN KEY (`deck_id`) REFERENCES `decks`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `deck_issues_deck_idx` ON `deck_issues` (`deck_id`,`slide_index`);