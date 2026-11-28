ALTER TABLE `feedback_events` ADD `example_status` enum('pending','ready','escalated');--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_text` varchar(1000);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_title` varchar(120);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_concept` varchar(120);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_source_kind` enum('current_slide','current_deck','course_deck','link','web');--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_source_title` varchar(300);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_source_slide` int;--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_source_url` varchar(1000);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `example_reason` enum('ai_unavailable','ai_failed');