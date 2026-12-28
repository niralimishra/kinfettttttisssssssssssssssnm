CREATE TABLE "shared_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"sender_user_id" integer NOT NULL,
	"connection_id" integer,
	"recipient_user_id" integer,
	"recipient_email" text,
	"file_name" text NOT NULL,
	"mime_type" text DEFAULT 'application/octet-stream' NOT NULL,
	"file_size" integer NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"data" "bytea" NOT NULL,
	"downloaded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shared_files" ADD CONSTRAINT "shared_files_sender_user_id_users_id_fk" FOREIGN KEY ("sender_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_files" ADD CONSTRAINT "shared_files_connection_id_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_files" ADD CONSTRAINT "shared_files_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_files_sender_idx" ON "shared_files" USING btree ("sender_user_id");--> statement-breakpoint
CREATE INDEX "shared_files_recipient_idx" ON "shared_files" USING btree ("recipient_user_id");--> statement-breakpoint
CREATE INDEX "shared_files_recipient_email_idx" ON "shared_files" USING btree ("recipient_email");