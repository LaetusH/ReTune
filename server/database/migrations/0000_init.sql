CREATE TABLE `courses` (
	`id` varchar(26) NOT NULL,
	`title` varchar(120) NOT NULL,
	`join_code` char(6) NOT NULL,
	`owner_id` varchar(26) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `courses_id` PRIMARY KEY(`id`),
	CONSTRAINT `courses_join_code_unique` UNIQUE(`join_code`)
);
--> statement-breakpoint
CREATE TABLE `decks` (
	`id` varchar(26) NOT NULL,
	`course_id` varchar(26) NOT NULL,
	`title` varchar(160) NOT NULL,
	`file_key` varchar(255) NOT NULL,
	`page_count` int NOT NULL,
	`size_bytes` int NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `decks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `enrollments` (
	`course_id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `enrollments_course_id_user_id_pk` PRIMARY KEY(`course_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `feedback_events` (
	`id` varchar(26) NOT NULL,
	`lecture_id` varchar(26) NOT NULL,
	`user_id` varchar(26) NOT NULL,
	`type` enum('too_fast','too_slow','need_example','question') NOT NULL,
	`slide_index` int,
	`text` varchar(500),
	`answered_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `feedback_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lectures` (
	`id` varchar(26) NOT NULL,
	`course_id` varchar(26) NOT NULL,
	`title` varchar(160),
	`status` enum('live','ended') NOT NULL DEFAULT 'live',
	`deck_id` varchar(26),
	`current_slide` int NOT NULL DEFAULT 0,
	`started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`ended_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `lectures_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(26) NOT NULL,
	`name` varchar(32) NOT NULL,
	`role` enum('lecturer','student') NOT NULL,
	`pin_hash` varchar(255),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `courses` ADD CONSTRAINT `courses_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `decks` ADD CONSTRAINT `decks_course_id_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `enrollments` ADD CONSTRAINT `enrollments_course_id_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `enrollments` ADD CONSTRAINT `enrollments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feedback_events` ADD CONSTRAINT `feedback_events_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feedback_events` ADD CONSTRAINT `feedback_events_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lectures` ADD CONSTRAINT `lectures_course_id_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lectures` ADD CONSTRAINT `lectures_deck_id_decks_id_fk` FOREIGN KEY (`deck_id`) REFERENCES `decks`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `courses_owner_idx` ON `courses` (`owner_id`);--> statement-breakpoint
CREATE INDEX `decks_course_idx` ON `decks` (`course_id`);--> statement-breakpoint
CREATE INDEX `enrollments_user_idx` ON `enrollments` (`user_id`);--> statement-breakpoint
CREATE INDEX `feedback_lecture_created_idx` ON `feedback_events` (`lecture_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `lectures_course_status_idx` ON `lectures` (`course_id`,`status`);