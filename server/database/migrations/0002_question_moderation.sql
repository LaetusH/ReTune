ALTER TABLE `feedback_events` ADD `moderation` enum('pending','useful','low_value','spam');--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `moderation_reason` varchar(120);--> statement-breakpoint
ALTER TABLE `feedback_events` ADD `moderation_source` enum('ai','lecturer','fallback');