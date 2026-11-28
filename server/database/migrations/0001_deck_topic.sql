ALTER TABLE `decks` ADD `topic_status` enum('ready','no_text','failed','disabled') DEFAULT 'disabled' NOT NULL;--> statement-breakpoint
ALTER TABLE `decks` ADD `topic_summary` varchar(1000);--> statement-breakpoint
ALTER TABLE `decks` ADD `topic_keywords` varchar(500);