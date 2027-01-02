# Business workspace release

This release is not yet applied to production. It does not change Stripe settings, prices, or subscription records.

Test the preview against the designated YOKUBO test Supabase project using the branch-scoped preview flag. Install sandbox-workspace-experience.sql only in that test project. Verify admin and non-admin access, Pro and Hotel experiences, team access, and agent creation with signed-in users.

Before production, recheck existing database definitions. Apply live-business-prerequisites.sql first, deploy the verified application, and only then apply live-hotel-plan-enforcement.sql. If deployment fails, do not apply enforcement. Hotel data remains in place when a plan changes. Preserve existing function definitions for rollback and verify access after deployment.
