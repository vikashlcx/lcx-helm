// Calls to the Slack Web API with the bot token. Form-encoded, which every method accepts.
export function slackApi(token, fetchFn = fetch) {
  return async function call(method, args = {}) {
    if (!token) throw new Error('SLACK_BOT_TOKEN is not set');
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(args)) if (v !== undefined && v !== null) form.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    const res = await fetchFn('https://slack.com/api/' + method, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    const data = await res.json();
    if (!data.ok) throw new Error(`Slack ${method}: ${data.error}`);
    return data;
  };
}
