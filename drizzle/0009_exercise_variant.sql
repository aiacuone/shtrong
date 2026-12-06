ALTER TABLE "routine_exercise" ADD COLUMN "variant_exercise_id" text;
--> statement-breakpoint
ALTER TABLE "routine_exercise" ADD COLUMN "variant_rep_range" text;
--> statement-breakpoint
ALTER TABLE "routine_exercise" ADD CONSTRAINT "routine_exercise_variant_exercise_id_exercise_id_fk" FOREIGN KEY ("variant_exercise_id") REFERENCES "public"."exercise"("id") ON DELETE set null ON UPDATE no action;
