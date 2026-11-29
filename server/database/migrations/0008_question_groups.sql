CREATE TABLE `question_groups` (
	`id` varchar(26) NOT NULL,
	`lecture_id` varchar(26) NOT NULL,
	`summary` varchar(300),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `question_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `question_group_id` varchar(26);--> statement-breakpoint
ALTER TABLE `question_groups` ADD CONSTRAINT `question_groups_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `question_groups_lecture_idx` ON `question_groups` (`lecture_id`);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD CONSTRAINT `feedback_events_question_group_id_question_groups_id_fk` FOREIGN KEY (`question_group_id`) REFERENCES `question_groups`(`id`) ON DELETE set null ON UPDATE no action;