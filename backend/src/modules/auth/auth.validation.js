const { z } = require("zod");

const registerSchema = z.object({
  body: z.object({
    firstName: z.string().min(1).max(60),
    lastName: z.string().min(1).max(60),
    email: z.string().email().transform((v) => v.trim().toLowerCase()),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .regex(/[A-Z]/, "Password must contain an uppercase letter")
      .regex(/[a-z]/, "Password must contain a lowercase letter")
      .regex(/[0-9]/, "Password must contain a number")
      .regex(/[^A-Za-z0-9]/, "Password must contain a special character"),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the terms" }) }),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().email().transform((v) => v.trim().toLowerCase()),
    password: z.string().min(1),
    remember: z.boolean().optional(),
    mfaCode: z.string().regex(/^\d{6}$/).optional(),
  }),
});

const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().email().transform((v) => v.trim().toLowerCase()),
  }),
});

const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(1),
    password: z
      .string()
      .min(10)
      .regex(/[A-Z]/)
      .regex(/[a-z]/)
      .regex(/[0-9]/)
      .regex(/[^A-Za-z0-9]/),
  }),
});

const verifyEmailSchema = z.object({
  body: z.object({
    token: z.string().min(1),
  }),
});

const resendVerificationSchema = z.object({
  body: z.object({
    email: z.string().email().transform((v) => v.trim().toLowerCase()),
  }),
});

const mfaEnableSchema = z.object({
  body: z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }),
});

const mfaDisableSchema = z.object({
  body: z.object({ password: z.string().min(1) }),
});

const refreshTokenSchema = z.object({ body: z.object({}).optional() });

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  mfaEnableSchema,
  mfaDisableSchema,
};
