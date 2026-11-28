ALTER TABLE `decks` ADD `proofread_revision` int;--> statement-breakpoint
-- Finished checks so far were for the file as it is now.
UPDATE `decks` SET `proofread_revision` = `revision` WHERE `proofread_status` IN ('ready', 'no_text');