ALTER TABLE "carts" DROP CONSTRAINT "carts_merged_into_id_carts_id_fk";
--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_merged_into_id_carts_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;