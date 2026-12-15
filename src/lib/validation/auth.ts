import { z } from "zod";

/**
 * Server-side validation for the authentication forms.
 *
 * These bounds mirror `emailAndPassword` in `src/lib/auth.ts` on purpose: Better
 * Auth enforces its own minimum and maximum, and a schema that disagreed would
 * either reject input the library accepts or hand it input it rejects, turning a
 * field error into a thrown `APIError`. Change one and change the other.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "That email address is too long.")
  // Lowercased so `A@example.com` and `a@example.com` cannot become two
  // accounts: `user.email` is unique, and Postgres compares text case
  // sensitively.
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`);

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Enter your name.")
      .max(100, "That name is too long."),
    email,
    password,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  // Reported against the field the reader can act on, rather than at form level.
  .refine((values) => values.password === values.confirmPassword, {
    message: "Both passwords must match.",
    path: ["confirmPassword"],
  });

/**
 * Deliberately not `password` — only that something was typed. Rejecting a
 * seven-character attempt as "too short" tells an attacker the stored password
 * is longer than that, and a wrong password is a wrong password either way.
 */
export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const resetPasswordSchema = z.object({
  password,
  confirmPassword: z.string().min(1, "Confirm your password."),
}).refine(value => value.password === value.confirmPassword, {
  message: "Both passwords must match.",
  path: ["confirmPassword"],
});
