ALTER TABLE "teams" ADD COLUMN "crest_light_media_id" uuid;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_crest_light_media_id_media_assets_id_fk" FOREIGN KEY ("crest_light_media_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "teams_crest_light_media_id_idx" ON "teams" USING btree ("crest_light_media_id");--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_crest_light_check" CHECK ("teams"."crest_light_media_id" IS NULL OR "teams"."is_own_club");