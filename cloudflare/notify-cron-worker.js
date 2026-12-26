/**
 * Cloudflare Cron Worker for Life Manager scheduled notifications.
 *
 * Runs every 15 minutes and calls the authenticated Pages Function.
 * The SCHEDULER_SECRET must match the secret bound to the Pages project.
 */
export default {
  async scheduled(_controller, env) {
    if (!env.SCHEDULER_SECRET) {
      console.error("SCHEDULER_SECRET is not configured.");
      return;
    }

    const response = await fetch("https://life-manager-41d.pages.dev/api/notify-scheduled", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.SCHEDULER_SECRET}`,
      },
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error(`Notification endpoint failed (${response.status}): ${detail.slice(0, 300)}`);
      return;
    }

    const result = await response.json().catch(() => null);
    console.log("Life Manager notification batch completed.", result);
  },
};
