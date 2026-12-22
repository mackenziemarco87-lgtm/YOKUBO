import { handleSchedule } from '@vercel/schedules';
import { createClient } from '@supabase/supabase-js';
import { runNotificationJob } from '../lib/notification-job.mjs';

export const POST = handleSchedule(async () => {
  const result = await runNotificationJob({ createClient });
  if (!['disabled', 'verified', 'idle', 'batch_complete'].includes(result.state)) throw new Error(`Notification job: ${result.state}`);
  console.log(`Notification job: ${result.state}`);
});

