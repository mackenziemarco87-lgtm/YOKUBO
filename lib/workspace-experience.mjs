const sandboxUrl = "https://czviflglxvhbmmjdphbm.supabase.co";

/** Preview is opt-in and can only run against the designated sandbox project. */
export function workspaceExperienceMode(env = process.env) {
  if (env.VERCEL_ENV === "production") return "live";
  if (
    env.VERCEL_ENV === "preview" &&
    env.YOKUBO_BUSINESS_EXPERIENCE_PREVIEW === "true" &&
    env.NEXT_PUBLIC_SUPABASE_URL === sandboxUrl
  ) return "sandbox";
  return null;
}
