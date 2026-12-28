CREATE TABLE "user_identities" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"type" text NOT NULL,
	"value" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "gifts" ADD COLUMN "recipient_email" text;--> statement-breakpoint
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_identities_user_idx" ON "user_identities" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_identities_verified_uidx" ON "user_identities" USING btree ("type","value") WHERE "user_identities"."verified" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "user_identities_user_value_uidx" ON "user_identities" USING btree ("user_id","type","value");