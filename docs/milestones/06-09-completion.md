# Milestones 6–9

| # | What was built |
| --- | --- |
| 6 | Skill evidence, learning goals, the application board (drag between stages), interview rounds, the prep checklist. |
| 8 | Weekly and monthly reports from real rows, CSV export, editable time history. |
| 7 | Read-only GitHub sync, contribution heatmap, monthly trends, languages, repositories linked to projects. |
| 9 | Streaming mentor chat, weekly insight, interview-practice starters, daily limits. |

## Database

`20261211120000_m6_m9` only adds tables, nullable columns, indexes and constraints on the new tables. Existing rows aren't changed. Apply it **before** running this code on a database.

## Good to know

- **GitHub:** syncs when the page is opened and data is older than 6 hours, or with **Sync now**. Everything is fetched first and saved in one transaction, so a failed sync changes nothing. Disconnecting deletes the synced data.
- **AI Mentor:** set `ANTHROPIC_API_KEY` in `.env.local`, and a spending limit in the Claude Console. Default model `claude-opus-5-5` (`DEVOS_MENTOR_MODEL` overrides it). 20 requests per UTC day, and no new ones after 60,000 output tokens.
- If Claude's safety system declines a message, Anthropic may retry it on another Claude model within the same request.

## Limitations

- The GitHub sync was tested with a faked API and its queries against the real one; the mentor was tested with a fake Claude. The first live sync and chat need the owner's own account and key.
- At most 500 public repositories are synced. Private repositories are never read.
- Security headers, shared rate limits and deployment are Milestone 10.
